-- Applied to the TechApp Supabase project; staging only, not production cutover.
create table public.techapp_drive_staging (
  owner_key text primary key check (owner_key ~ '^[0-9a-f]{64}$'),
  drive_root text not null,
  drive_revision text not null,
  entries jsonb not null check (jsonb_typeof(entries) = 'array'),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  captured_at timestamptz not null default now(),
  entry_count integer generated always as (jsonb_array_length(entries)) stored
);
alter table public.techapp_drive_staging enable row level security;
revoke all on table public.techapp_drive_staging from public, anon, authenticated;
grant select, insert, update on table public.techapp_drive_staging to service_role;
comment on table public.techapp_drive_staging is 'Account-isolated migration staging; Drive remains authoritative until verified cutover. No direct client access.';
