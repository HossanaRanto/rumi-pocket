-- Rumi Pocket — initial schema
-- Accounts (auth.users) are separate from pockets. A user can own many pockets
-- and be invited to others as editor or viewer. Every pocket-owned row carries
-- pocket_id so row level security is one membership check.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Pockets and membership
-- ---------------------------------------------------------------------------
create table public.pockets (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  base_currency text not null default 'MGA' check (base_currency ~ '^[A-Z]{3,5}$'),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create type public.pocket_role as enum ('owner', 'editor', 'viewer');

create table public.pocket_members (
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.pocket_role not null,
  created_at timestamptz not null default now(),
  primary key (pocket_id, user_id)
);
create index on public.pocket_members (user_id);

-- Membership helpers (security definer so policies don't recurse).
create or replace function public.pocket_role_of(p_pocket uuid)
returns public.pocket_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.pocket_members
  where pocket_id = p_pocket and user_id = auth.uid();
$$;

create or replace function public.is_pocket_member(p_pocket uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pocket_members
    where pocket_id = p_pocket and user_id = auth.uid()
  );
$$;

create or replace function public.can_edit_pocket(p_pocket uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pocket_members
    where pocket_id = p_pocket and user_id = auth.uid() and role in ('owner', 'editor')
  );
$$;

create or replace function public.is_pocket_owner(p_pocket uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pocket_members
    where pocket_id = p_pocket and user_id = auth.uid() and role = 'owner'
  );
$$;

-- The creator becomes owner, and gets a starter set of categories.
create or replace function public.handle_new_pocket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_food uuid;
  v_home uuid;
  v_move uuid;
begin
  insert into public.pocket_members (pocket_id, user_id, role)
  values (new.id, new.owner_id, 'owner');

  insert into public.categories (pocket_id, name, kind, color) values (new.id, 'Food', 'expense', '#c50f1f') returning id into v_food;
  insert into public.categories (pocket_id, name, kind, color) values (new.id, 'Home', 'expense', '#0f6cbd') returning id into v_home;
  insert into public.categories (pocket_id, name, kind, color) values (new.id, 'Transport', 'expense', '#8764b8') returning id into v_move;
  insert into public.categories (pocket_id, parent_id, name, kind, color) values
    (new.id, v_food, 'Groceries', 'expense', '#c50f1f'),
    (new.id, v_food, 'Eating out', 'expense', '#c50f1f'),
    (new.id, v_home, 'Rent', 'expense', '#0f6cbd'),
    (new.id, v_home, 'Electricity & water', 'expense', '#0f6cbd'),
    (new.id, v_move, 'Taxi & bus', 'expense', '#8764b8'),
    (new.id, v_move, 'Fuel', 'expense', '#8764b8');
  insert into public.categories (pocket_id, name, kind, color) values
    (new.id, 'Health', 'expense', '#038387'),
    (new.id, 'Family', 'expense', '#ca5010'),
    (new.id, 'Salary', 'income', '#107c10'),
    (new.id, 'Freelance', 'income', '#107c10'),
    (new.id, 'Other income', 'income', '#107c10');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Money: platforms, categories, rates
-- ---------------------------------------------------------------------------
create type public.platform_kind as enum ('bank', 'mobile_money', 'online', 'cash', 'other');

create table public.platforms (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.platform_kind not null default 'other',
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  opening_balance numeric(18, 2) not null default 0,
  -- Only meaningful for cash: how much you allow yourself to spend per week.
  weekly_limit numeric(18, 2) check (weekly_limit is null or weekly_limit >= 0),
  color text not null default '#0f6cbd',
  archived boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.platforms (pocket_id);

create type public.category_kind as enum ('expense', 'income');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  parent_id uuid references public.categories (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.category_kind not null default 'expense',
  color text not null default '#616161',
  created_at timestamptz not null default now()
);
create index on public.categories (pocket_id);

create trigger on_pocket_created
  after insert on public.pockets
  for each row execute function public.handle_new_pocket();

-- Manual exchange rates used to total everything in the pocket's base currency.
create table public.exchange_rates (
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  rate_to_base numeric(20, 8) not null check (rate_to_base > 0),
  updated_at timestamptz not null default now(),
  primary key (pocket_id, currency)
);

-- ---------------------------------------------------------------------------
-- Budgets
-- ---------------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  platform_id uuid not null references public.platforms (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  note text,
  created_at timestamptz not null default now(),
  unique (platform_id, month)
);
create index on public.budgets (pocket_id, month);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete cascade,
  parent_id uuid references public.budget_items (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category_id uuid references public.categories (id) on delete set null,
  planned_amount numeric(18, 2) not null default 0 check (planned_amount >= 0),
  planned_on date,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.budget_items (budget_id);

-- ---------------------------------------------------------------------------
-- Debts
-- ---------------------------------------------------------------------------
create type public.debt_direction as enum ('borrowed', 'lent');

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  direction public.debt_direction not null,
  counterparty text not null check (char_length(counterparty) between 1 and 80),
  principal numeric(18, 2) not null check (principal > 0),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  started_on date not null default current_date,
  due_on date,
  note text,
  -- The expense this debt paid for (optional).
  budget_item_id uuid references public.budget_items (id) on delete set null,
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.debts (pocket_id);

-- ---------------------------------------------------------------------------
-- Transfers, expected payments, transactions
-- ---------------------------------------------------------------------------
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  from_platform_id uuid not null references public.platforms (id) on delete cascade,
  to_platform_id uuid not null references public.platforms (id) on delete cascade,
  from_amount numeric(18, 2) not null check (from_amount > 0),
  to_amount numeric(18, 2) not null check (to_amount > 0),
  fee numeric(18, 2) not null default 0 check (fee >= 0),
  rate numeric(20, 8) not null check (rate > 0),
  occurred_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  check (from_platform_id <> to_platform_id)
);
create index on public.transfers (pocket_id, occurred_on);

create type public.expected_status as enum ('pending', 'received', 'cancelled');

create table public.expected_payments (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  platform_id uuid not null references public.platforms (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  payer text,
  amount numeric(18, 2) not null check (amount > 0),
  expected_on date not null,
  category_id uuid references public.categories (id) on delete set null,
  status public.expected_status not null default 'pending',
  note text,
  created_at timestamptz not null default now()
);
create index on public.expected_payments (pocket_id, expected_on);

create type public.tx_kind as enum (
  'income',          -- money received on a platform
  'expense',         -- money spent
  'transfer_out',    -- leg of a transfer
  'transfer_in',     -- leg of a transfer
  'transfer_fee',    -- fee taken by the source platform
  'adjustment',      -- correction after counting/checking a balance
  'debt_received',   -- borrowed money arrives
  'debt_given',      -- money lent leaves
  'debt_repaid',     -- you pay back a debt
  'debt_collected'   -- someone pays you back
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  -- Null only for an expense paid directly by a lender (no platform moved).
  platform_id uuid references public.platforms (id) on delete cascade,
  kind public.tx_kind not null,
  -- Signed, in the platform's currency (or the debt's currency when platform is null):
  -- positive = money in, negative = money out.
  amount numeric(18, 2) not null check (amount <> 0),
  occurred_on date not null default current_date,
  description text,
  category_id uuid references public.categories (id) on delete set null,
  budget_item_id uuid references public.budget_items (id) on delete set null,
  transfer_id uuid references public.transfers (id) on delete cascade,
  expected_payment_id uuid references public.expected_payments (id) on delete set null,
  debt_id uuid references public.debts (id) on delete cascade,
  -- For debt repayments: how much of the debt this settles, in the debt's currency.
  debt_amount numeric(18, 2),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (platform_id is not null or (kind = 'expense' and debt_id is not null))
);
create index on public.transactions (pocket_id, occurred_on);
create index on public.transactions (platform_id, occurred_on);
create index on public.transactions (budget_item_id);
create index on public.transactions (debt_id);

-- Keep pocket_id consistent with the parent rows (prevents cross-pocket links).
create or replace function public.assert_same_pocket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'transactions' then
    if new.platform_id is not null and not exists (select 1 from public.platforms where id = new.platform_id and pocket_id = new.pocket_id) then
      raise exception 'Platform belongs to another pocket';
    end if;
    if new.budget_item_id is not null and not exists (select 1 from public.budget_items where id = new.budget_item_id and pocket_id = new.pocket_id) then
      raise exception 'Budget item belongs to another pocket';
    end if;
    if new.category_id is not null and not exists (select 1 from public.categories where id = new.category_id and pocket_id = new.pocket_id) then
      raise exception 'Category belongs to another pocket';
    end if;
    if new.debt_id is not null and not exists (select 1 from public.debts where id = new.debt_id and pocket_id = new.pocket_id) then
      raise exception 'Debt belongs to another pocket';
    end if;
  elsif tg_table_name = 'budgets' then
    if not exists (select 1 from public.platforms where id = new.platform_id and pocket_id = new.pocket_id) then
      raise exception 'Platform belongs to another pocket';
    end if;
  elsif tg_table_name = 'budget_items' then
    if not exists (select 1 from public.budgets where id = new.budget_id and pocket_id = new.pocket_id) then
      raise exception 'Budget belongs to another pocket';
    end if;
    if new.parent_id is not null and not exists (select 1 from public.budget_items where id = new.parent_id and budget_id = new.budget_id and parent_id is null) then
      raise exception 'A sub-expense must sit under a top-level expense of the same budget';
    end if;
  elsif tg_table_name = 'categories' then
    if new.parent_id is not null and not exists (select 1 from public.categories where id = new.parent_id and pocket_id = new.pocket_id and parent_id is null) then
      raise exception 'A sub-category must sit under a top-level category of the same pocket';
    end if;
  elsif tg_table_name = 'expected_payments' then
    if not exists (select 1 from public.platforms where id = new.platform_id and pocket_id = new.pocket_id) then
      raise exception 'Platform belongs to another pocket';
    end if;
  elsif tg_table_name = 'debts' then
    if new.budget_item_id is not null and not exists (select 1 from public.budget_items where id = new.budget_item_id and pocket_id = new.pocket_id) then
      raise exception 'Budget item belongs to another pocket';
    end if;
  end if;
  return new;
end;
$$;

create trigger same_pocket before insert or update on public.transactions for each row execute function public.assert_same_pocket();
create trigger same_pocket before insert or update on public.budgets for each row execute function public.assert_same_pocket();
create trigger same_pocket before insert or update on public.budget_items for each row execute function public.assert_same_pocket();
create trigger same_pocket before insert or update on public.categories for each row execute function public.assert_same_pocket();
create trigger same_pocket before insert or update on public.expected_payments for each row execute function public.assert_same_pocket();
create trigger same_pocket before insert or update on public.debts for each row execute function public.assert_same_pocket();

-- ---------------------------------------------------------------------------
-- Views (security_invoker so RLS of the caller applies)
-- ---------------------------------------------------------------------------
create view public.platform_balances with (security_invoker = true) as
select
  p.id as platform_id,
  p.pocket_id,
  p.opening_balance + coalesce((select sum(t.amount) from public.transactions t where t.platform_id = p.id), 0) as balance
from public.platforms p;

create view public.debt_balances with (security_invoker = true) as
select
  d.id as debt_id,
  d.pocket_id,
  coalesce((
    select sum(t.debt_amount) from public.transactions t
    where t.debt_id = d.id and t.kind in ('debt_repaid', 'debt_collected')
  ), 0) as settled,
  d.principal - coalesce((
    select sum(t.debt_amount) from public.transactions t
    where t.debt_id = d.id and t.kind in ('debt_repaid', 'debt_collected')
  ), 0) as remaining
from public.debts d;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.pockets enable row level security;
alter table public.pocket_members enable row level security;
alter table public.platforms enable row level security;
alter table public.categories enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.budgets enable row level security;
alter table public.budget_items enable row level security;
alter table public.debts enable row level security;
alter table public.transfers enable row level security;
alter table public.expected_payments enable row level security;
alter table public.transactions enable row level security;

-- Profiles: yourself, and people you share a pocket with.
create policy "profiles: read self and pocket mates" on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.pocket_members me
      join public.pocket_members them on them.pocket_id = me.pocket_id
      where me.user_id = auth.uid() and them.user_id = profiles.id
    )
  );
create policy "profiles: update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Pockets
create policy "pockets: members read" on public.pockets for select to authenticated
  using (public.is_pocket_member(id) or owner_id = auth.uid());
create policy "pockets: anyone creates own" on public.pockets for insert to authenticated
  with check (owner_id = auth.uid());
create policy "pockets: owner updates" on public.pockets for update to authenticated
  using (public.is_pocket_owner(id)) with check (public.is_pocket_owner(id));
create policy "pockets: owner deletes" on public.pockets for delete to authenticated
  using (public.is_pocket_owner(id));

-- Members: read by members; managed by owner through RPCs; a member may leave.
create policy "members: members read" on public.pocket_members for select to authenticated
  using (public.is_pocket_member(pocket_id));
create policy "members: leave" on public.pocket_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner') or (public.is_pocket_owner(pocket_id) and role <> 'owner'));
create policy "members: owner changes role" on public.pocket_members for update to authenticated
  using (public.is_pocket_owner(pocket_id) and role <> 'owner')
  with check (public.is_pocket_owner(pocket_id) and role <> 'owner');

-- Pocket-owned data: members read, owners/editors write.
do $$
declare
  t text;
begin
  foreach t in array array['platforms', 'categories', 'exchange_rates', 'budgets', 'budget_items', 'debts', 'transfers', 'expected_payments', 'transactions']
  loop
    execute format('create policy "%1$s: members read" on public.%1$I for select to authenticated using (public.is_pocket_member(pocket_id))', t);
    execute format('create policy "%1$s: editors insert" on public.%1$I for insert to authenticated with check (public.can_edit_pocket(pocket_id))', t);
    execute format('create policy "%1$s: editors update" on public.%1$I for update to authenticated using (public.can_edit_pocket(pocket_id)) with check (public.can_edit_pocket(pocket_id))', t);
    execute format('create policy "%1$s: editors delete" on public.%1$I for delete to authenticated using (public.can_edit_pocket(pocket_id))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs for multi-row operations (run as the caller: RLS still applies)
-- ---------------------------------------------------------------------------

-- Share a pocket with another account by email.
create or replace function public.share_pocket(p_pocket uuid, p_email text, p_role public.pocket_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.is_pocket_owner(p_pocket) then
    raise exception 'Only the owner can share this pocket';
  end if;
  if p_role = 'owner' then
    raise exception 'A pocket has a single owner';
  end if;
  select id into v_user from public.profiles where email = lower(trim(p_email));
  if v_user is null then
    raise exception 'No Rumi Pocket account uses %. Ask them to sign up first.', p_email;
  end if;
  if v_user = auth.uid() then
    raise exception 'You already own this pocket';
  end if;
  insert into public.pocket_members (pocket_id, user_id, role)
  values (p_pocket, v_user, p_role)
  on conflict (pocket_id, user_id) do update set role = excluded.role
  where public.pocket_members.role <> 'owner';
end;
$$;

-- Move money between platforms with a manual rate.
create or replace function public.create_transfer(
  p_pocket uuid,
  p_from uuid,
  p_to uuid,
  p_from_amount numeric,
  p_to_amount numeric,
  p_fee numeric,
  p_occurred_on date,
  p_note text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_from_name text;
  v_to_name text;
begin
  select name into v_from_name from public.platforms where id = p_from and pocket_id = p_pocket;
  select name into v_to_name from public.platforms where id = p_to and pocket_id = p_pocket;
  if v_from_name is null or v_to_name is null then
    raise exception 'Pick two platforms of this pocket';
  end if;

  insert into public.transfers (pocket_id, from_platform_id, to_platform_id, from_amount, to_amount, fee, rate, occurred_on, note)
  values (p_pocket, p_from, p_to, p_from_amount, p_to_amount, coalesce(p_fee, 0), p_to_amount / p_from_amount, p_occurred_on, p_note)
  returning id into v_id;

  insert into public.transactions (pocket_id, platform_id, kind, amount, occurred_on, description, transfer_id) values
    (p_pocket, p_from, 'transfer_out', -p_from_amount, p_occurred_on, 'To ' || v_to_name, v_id),
    (p_pocket, p_to, 'transfer_in', p_to_amount, p_occurred_on, 'From ' || v_from_name, v_id);

  if coalesce(p_fee, 0) > 0 then
    insert into public.transactions (pocket_id, platform_id, kind, amount, occurred_on, description, transfer_id)
    values (p_pocket, p_from, 'transfer_fee', -p_fee, p_occurred_on, 'Transfer fee to ' || v_to_name, v_id);
  end if;

  return v_id;
end;
$$;

-- Mark an expected payment as received (amount can differ from what was expected).
create or replace function public.receive_expected_payment(p_id uuid, p_amount numeric, p_occurred_on date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ep public.expected_payments;
  v_tx uuid;
begin
  select * into v_ep from public.expected_payments where id = p_id for update;
  if v_ep.id is null then
    raise exception 'Expected payment not found';
  end if;
  if v_ep.status <> 'pending' then
    raise exception 'This payment is already %', v_ep.status;
  end if;

  insert into public.transactions (pocket_id, platform_id, kind, amount, occurred_on, description, category_id, expected_payment_id)
  values (v_ep.pocket_id, v_ep.platform_id, 'income', p_amount, p_occurred_on,
          v_ep.title || coalesce(' — ' || v_ep.payer, ''), v_ep.category_id, v_ep.id)
  returning id into v_tx;

  update public.expected_payments set status = 'received' where id = p_id;
  return v_tx;
end;
$$;

-- Count your cash: records the difference between what the app expects and what
-- you actually hold, as an adjustment. Negative differences count as spending.
create or replace function public.reconcile_platform(p_platform uuid, p_counted numeric, p_occurred_on date, p_note text)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_pocket uuid;
  v_balance numeric;
  v_diff numeric;
begin
  select pocket_id into v_pocket from public.platforms where id = p_platform;
  if v_pocket is null then
    raise exception 'Platform not found';
  end if;
  select balance into v_balance from public.platform_balances where platform_id = p_platform;
  v_diff := p_counted - v_balance;
  if v_diff <> 0 then
    insert into public.transactions (pocket_id, platform_id, kind, amount, occurred_on, description)
    values (v_pocket, p_platform, 'adjustment', v_diff, p_occurred_on,
            coalesce(nullif(trim(p_note), ''), case when v_diff < 0 then 'Untracked spending (counted)' else 'Found money (counted)' end));
  end if;
  return v_diff;
end;
$$;

grant execute on function public.share_pocket(uuid, text, public.pocket_role) to authenticated;
grant execute on function public.create_transfer(uuid, uuid, uuid, numeric, numeric, numeric, date, text) to authenticated;
grant execute on function public.receive_expected_payment(uuid, numeric, date) to authenticated;
grant execute on function public.reconcile_platform(uuid, numeric, date, text) to authenticated;
