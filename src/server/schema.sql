create table if not exists tills (
  code text primary key,
  key_hash text not null unique,
  device_id text
);

-- Every accepted entry, so a retried upload is applied only once.
create table if not exists applied_ops (
  id text primary key,
  till text not null,
  seq integer not null,
  type text not null,
  payload jsonb not null,
  till_time timestamptz not null,
  received_at timestamptz not null default now()
);

create table if not exists products (
  id text primary key,
  name text not null,
  sku text not null,
  barcode text not null,
  category text not null,
  price bigint not null,
  vat_rate double precision not null,
  low_stock_at integer not null,
  stock integer not null default 0,
  deleted boolean not null default false
);
create unique index if not exists products_barcode on products (barcode) where not deleted;
create unique index if not exists products_sku on products (lower(sku)) where not deleted;

create table if not exists sales (
  id text primary key,
  till text not null,
  invoice text not null unique,
  at timestamptz not null,
  cashier text not null,
  customer text not null,
  total bigint not null,
  data jsonb not null,
  refunded_at timestamptz,
  refund_shift_id text,
  received_at timestamptz not null default now()
);

-- Added after the first tables; safe to run again on an existing database.
alter table sales add column if not exists phone text;
create index if not exists sales_phone on sales (phone) where phone is not null;

create table if not exists sale_lines (
  sale_id text not null references sales (id),
  line integer not null,
  product_id text not null,
  name text not null,
  qty integer not null,
  unit_price bigint not null,
  primary key (sale_id, line)
);

create table if not exists shifts (
  id text primary key,
  till text not null,
  cashier text not null,
  opened_at timestamptz not null,
  opening_float bigint not null,
  closed_at timestamptz,
  counted_cash bigint,
  expected_cash bigint
);

create table if not exists stock_movements (
  id bigserial primary key,
  product_id text not null,
  delta integer not null,
  op_id text not null,
  at timestamptz not null default now()
);

create table if not exists catalog_revision (
  one boolean primary key default true check (one),
  revision bigint not null
);
insert into catalog_revision (revision) values (1) on conflict do nothing;
