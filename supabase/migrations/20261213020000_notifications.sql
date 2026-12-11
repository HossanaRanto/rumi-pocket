-- Notifications are worked out from the data (payments due, limits, …); this table only
-- remembers which ones each person has read, by a stable key.
create table public.notification_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  read_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.notification_reads enable row level security;
create policy "notification_reads: own" on public.notification_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.notification_reads to authenticated;
