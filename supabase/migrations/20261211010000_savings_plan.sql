-- Savings plan: what each platform is for, and per-pocket saving rules.

create type public.platform_purpose as enum ('spending', 'savings', 'investment');

alter table public.platforms
  add column purpose public.platform_purpose not null default 'spending';

comment on column public.platforms.purpose is
  'spending: day-to-day money the plan keeps above the safety floor; savings / investment: where money is set aside.';

create table public.pocket_plans (
  pocket_id uuid primary key references public.pockets (id) on delete cascade,
  -- Never let spending platforms drop below this (in the pocket base currency). Null = automatic (one week of usual spending).
  safety_floor numeric(18, 2) check (safety_floor >= 0),
  -- Share of the month's income to set aside.
  save_goal_pct numeric(5, 2) not null default 20 check (save_goal_pct between 0 and 100),
  -- Once the emergency fund is full, the share of set-aside money that goes to investment platforms.
  invest_share_pct numeric(5, 2) not null default 30 check (invest_share_pct between 0 and 100),
  -- Emergency fund target, in months of usual spending.
  emergency_months numeric(4, 1) not null default 3 check (emergency_months between 0 and 24),
  updated_at timestamptz not null default now()
);

alter table public.pocket_plans enable row level security;

create policy "pocket_plans: members read" on public.pocket_plans for select to authenticated
  using (public.is_pocket_member(pocket_id));
create policy "pocket_plans: editors insert" on public.pocket_plans for insert to authenticated
  with check (public.can_edit_pocket(pocket_id));
create policy "pocket_plans: editors update" on public.pocket_plans for update to authenticated
  using (public.can_edit_pocket(pocket_id)) with check (public.can_edit_pocket(pocket_id));
create policy "pocket_plans: editors delete" on public.pocket_plans for delete to authenticated
  using (public.can_edit_pocket(pocket_id));

grant select, insert, update, delete on public.pocket_plans to authenticated;
