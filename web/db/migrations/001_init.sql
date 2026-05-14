create table admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null,
  password_hash text not null,
  role text not null check (role in ('admin', 'scanner')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  admin_id uuid not null references admin_users on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (admin_id);

create table events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  event_date date not null,
  start_time time not null,
  end_time time not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  student_id text not null,
  name text not null,
  dob_hmac text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, student_id)
);
create index on participants (event_id, dob_hmac);

create table coupons (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index on coupons (participant_id);
-- A participant can hold any number of revoked coupons but only one live one.
create unique index one_live_coupon_per_participant on coupons (participant_id) where revoked_at is null;

-- The two unique constraints are what make lunch single-use, whatever the application does.
create table redemptions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  participant_id uuid not null unique references participants on delete cascade,
  coupon_id uuid not null unique references coupons on delete cascade,
  admin_id uuid references admin_users on delete set null,
  admin_name text not null,
  scan_id uuid not null,
  redeemed_at timestamptz not null default now()
);
create index on redemptions (event_id, redeemed_at desc);

create table audit_logs (
  id bigint generated always as identity primary key,
  event_id uuid references events on delete cascade,
  admin_id uuid references admin_users on delete set null,
  admin_name text not null,
  action text not null,
  result text,
  student_id text,
  student_name text,
  created_at timestamptz not null default now()
);
create index on audit_logs (event_id, id desc);

create table rate_limits (
  key text primary key,
  count int not null,
  resets_at timestamptz not null
);

-- Supabase exposes the public schema over its REST API. RLS with no policies closes that door;
-- this app connects as the table owner, which RLS does not restrict.
alter table admin_users enable row level security;
alter table sessions enable row level security;
alter table events enable row level security;
alter table participants enable row level security;
alter table coupons enable row level security;
alter table redemptions enable row level security;
alter table audit_logs enable row level security;
alter table rate_limits enable row level security;
alter table schema_migrations enable row level security;
