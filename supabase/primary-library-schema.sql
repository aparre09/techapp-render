create table public.techapp_library (
 owner_key text primary key check(owner_key ~ '^[0-9a-f]{64}$'),
 drive_root text not null,
 drive_base text not null,
 revision uuid not null,
 entries jsonb not null check(jsonb_typeof(entries)='array'),
 settings jsonb not null check(jsonb_typeof(settings)='object'),
 updated_at timestamptz not null default now(),
 entry_count integer generated always as (jsonb_array_length(entries)) stored
);
alter table public.techapp_library enable row level security;
revoke all on public.techapp_library from public, anon, authenticated;
grant select,insert,update on public.techapp_library to service_role;
comment on table public.techapp_library is 'Live Google-account-isolated library metadata. Writes compare revision atomically. Documents remain in Drive.';
