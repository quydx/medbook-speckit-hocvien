const { pool } = require("./pool");

async function migrate() {
  await pool.query(`
    create table if not exists patients (
      id serial primary key,
      name varchar(150) not null,
      phone varchar(30) not null
    );

    create table if not exists users (
      id serial primary key,
      name varchar(150) not null,
      email varchar(150) unique not null,
      demo_password varchar(80) not null default 'demo123',
      role varchar(20) not null check (role in ('patient', 'staff')),
      patient_id integer references patients(id)
    );

    alter table users add column if not exists demo_password varchar(80) not null default 'demo123';

    create table if not exists specializations (
      id serial primary key,
      name varchar(120) unique not null
    );

    create table if not exists doctors (
      id serial primary key,
      name varchar(150) not null,
      title varchar(150) not null,
      room varchar(50) not null,
      specialization_id integer not null references specializations(id)
    );

    create table if not exists slots (
      id serial primary key,
      doctor_id integer not null references doctors(id),
      date date not null,
      start_time time not null,
      end_time time not null,
      status varchar(20) not null default 'available' check (status in ('available', 'booked'))
    );

    create table if not exists appointments (
      id serial primary key,
      patient_id integer not null references patients(id),
      slot_id integer not null references slots(id),
      status varchar(20) not null default 'booked' check (status in ('booked', 'confirmed', 'cancelled')),
      type varchar(20) not null default 'in_person' check (type in ('in_person', 'online')),
      created_at timestamptz not null default now()
    );

    create unique index if not exists one_active_appointment_per_slot
      on appointments(slot_id)
      where status in ('booked', 'confirmed');

    -- Waiting list (Dynamic Appointment Rescheduling & Waiting List Management).
    -- Xem spec/waitlist-feature.md mục 4 (Data Model) cho lý do từng cột/chỉ mục.
    create table if not exists waitlist_entries (
      id serial primary key,
      patient_id integer not null references patients(id),
      specialization_id integer not null references specializations(id),
      doctor_id integer references doctors(id),
      priority varchar(20) not null default 'thuong'
        check (priority in ('khan_cap', 'uu_tien', 'thuong')),
      status varchar(20) not null default 'dang_cho'
        check (status in ('dang_cho', 'da_nhan', 'da_rut')),
      created_at timestamptz not null default now()
    );

    create table if not exists waitlist_offers (
      id serial primary key,
      waitlist_entry_id integer not null references waitlist_entries(id),
      slot_id integer not null references slots(id),
      status varchar(20) not null default 'dang_cho'
        check (status in ('dang_cho', 'da_nhan', 'tu_choi', 'het_han', 'huy')),
      offered_at timestamptz not null default now(),
      expires_at timestamptz not null
    );

    -- BR-04: tối đa 1 offer "dang_cho" cho mỗi slot cùng lúc (giữ slot riêng).
    create unique index if not exists one_active_offer_per_slot
      on waitlist_offers(slot_id)
      where status = 'dang_cho';

    -- Outbox nội bộ (Architecture Decision Option C): tín hiệu "slot này vừa giải phóng",
    -- domain-agnostic, ghi trong cùng giao dịch với cancelAppointment/updateSlot.
    create table if not exists waitlist_slot_events (
      id serial primary key,
      slot_id integer not null references slots(id),
      created_at timestamptz not null default now(),
      processed_at timestamptz
    );

    create table if not exists waitlist_audit_log (
      id serial primary key,
      waitlist_entry_id integer references waitlist_entries(id),
      action varchar(50) not null,
      actor_user_id integer references users(id),
      detail jsonb,
      created_at timestamptz not null default now()
    );

  `);
}

if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error);
      pool.end().finally(() => process.exit(1));
    });
}

module.exports = { migrate };
