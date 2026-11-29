create table public.conference_attendees (
  id uuid primary key default gen_random_uuid(),
  member_id uuid unique references public.members(id) on delete set null,
  full_name text not null,
  branch_name text not null,
  phone_number text,
  created_at timestamptz not null default now()
);

create table public.conference_service_registrations (
  id uuid primary key default gen_random_uuid(),
  attendee_id uuid not null references public.conference_attendees(id) on delete cascade,
  service_key text not null check (service_key in (
    'ministers-conference',
    'testimonies-birthings-service',
    'flamboyant-ladies-conference',
    'men-of-purpose-conference',
    'new-season-activation-service',
    'marriage-courtship-relationship-conference'
  )),
  checked_in_at timestamptz,
  synced_attendance boolean not null default false,
  unique (attendee_id, service_key)
);

alter table public.conference_attendees enable row level security;
alter table public.conference_service_registrations enable row level security;

grant select, insert, update, delete on public.conference_attendees to authenticated;
grant select, insert, update, delete on public.conference_service_registrations to authenticated;

create policy "Authenticated users manage conference attendees"
  on public.conference_attendees
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users manage conference registrations"
  on public.conference_service_registrations
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
