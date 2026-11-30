create table public.member_follow_ups (
  member_id uuid primary key references public.members(id) on delete cascade,
  contacted_at timestamptz,
  follow_up_date date
);

alter table public.member_follow_ups enable row level security;

grant select, insert, update on public.member_follow_ups to authenticated;

create policy "Authenticated users manage member follow-ups"
  on public.member_follow_ups
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
