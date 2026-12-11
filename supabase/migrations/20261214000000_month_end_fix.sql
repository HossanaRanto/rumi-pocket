-- Month-end balance fix: once a month, enter what each platform really holds. The gap with what the
-- app expects becomes one adjustment per platform (untracked spending, or money that was never recorded),
-- dated on the fix day, so the next month starts from true balances.

create table public.month_closings (
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  fixed_on date not null,
  closed_by uuid references auth.users (id) on delete set null default auth.uid(),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (pocket_id, month)
);

create table public.balance_fixes (
  id uuid primary key default gen_random_uuid(),
  pocket_id uuid not null references public.pockets (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  platform_id uuid not null references public.platforms (id) on delete cascade,
  fixed_on date not null,
  expected numeric(18, 2) not null,
  counted numeric(18, 2) not null,
  diff numeric(18, 2) not null,
  transaction_id uuid references public.transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (platform_id, month)
);
create index on public.balance_fixes (pocket_id, month);

alter table public.month_closings enable row level security;
alter table public.balance_fixes enable row level security;

create policy "month_closings: members read" on public.month_closings for select to authenticated
  using (public.is_pocket_member(pocket_id));
create policy "month_closings: editors insert" on public.month_closings for insert to authenticated
  with check (public.can_edit_pocket(pocket_id));
create policy "month_closings: editors update" on public.month_closings for update to authenticated
  using (public.can_edit_pocket(pocket_id)) with check (public.can_edit_pocket(pocket_id));
create policy "month_closings: editors delete" on public.month_closings for delete to authenticated
  using (public.can_edit_pocket(pocket_id));

create policy "balance_fixes: members read" on public.balance_fixes for select to authenticated
  using (public.is_pocket_member(pocket_id));
create policy "balance_fixes: editors insert" on public.balance_fixes for insert to authenticated
  with check (public.can_edit_pocket(pocket_id));
create policy "balance_fixes: editors update" on public.balance_fixes for update to authenticated
  using (public.can_edit_pocket(pocket_id)) with check (public.can_edit_pocket(pocket_id));
create policy "balance_fixes: editors delete" on public.balance_fixes for delete to authenticated
  using (public.can_edit_pocket(pocket_id));

grant select, insert, update, delete on public.month_closings, public.balance_fixes to authenticated;

-- p_counts: [{"platform_id": "...", "counted": 123.45}, ...]. Platforms left out are not touched.
-- Running it again for the same month replaces that month's earlier fix for each platform given.
create or replace function public.fix_month_balances(p_pocket uuid, p_month date, p_fixed_on date, p_counts jsonb, p_note text default null)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_platform uuid;
  v_counted numeric;
  v_expected numeric;
  v_diff numeric;
  v_tx uuid;
  v_total numeric := 0;
  v_label text := to_char(p_month, 'FMMonth YYYY');
begin
  if not public.can_edit_pocket(p_pocket) then
    raise exception 'You can only view this pocket. Ask the owner for editor access.';
  end if;
  if extract(day from p_month) <> 1 then
    raise exception 'The month must start on day 1';
  end if;
  if p_fixed_on < p_month then
    raise exception 'The fix date must be in or after the month it fixes';
  end if;
  if jsonb_typeof(p_counts) <> 'array' or jsonb_array_length(p_counts) = 0 then
    raise exception 'Enter at least one real balance';
  end if;

  for v_item in select * from jsonb_array_elements(p_counts) loop
    v_platform := (v_item ->> 'platform_id')::uuid;
    v_counted := round((v_item ->> 'counted')::numeric, 2);
    if v_counted is null then
      continue;
    end if;
    if not exists (select 1 from public.platforms where id = v_platform and pocket_id = p_pocket) then
      raise exception 'Platform not found in this pocket';
    end if;

    -- Undo this month's earlier fix for the platform, if any.
    delete from public.transactions
    where id in (select transaction_id from public.balance_fixes where platform_id = v_platform and month = p_month);
    delete from public.balance_fixes where platform_id = v_platform and month = p_month;

    select p.opening_balance + coalesce((select sum(t.amount) from public.transactions t
                                         where t.platform_id = p.id and t.occurred_on <= p_fixed_on), 0)
      into v_expected
    from public.platforms p where p.id = v_platform;

    v_diff := v_counted - v_expected;
    v_tx := null;
    if v_diff <> 0 then
      insert into public.transactions (pocket_id, platform_id, kind, amount, occurred_on, description)
      values (p_pocket, v_platform, 'adjustment', v_diff, p_fixed_on,
              case when v_diff < 0 then 'Month-end fix: untracked spending (' || v_label || ')'
                   else 'Month-end fix: money not recorded (' || v_label || ')' end)
      returning id into v_tx;
    end if;

    insert into public.balance_fixes (pocket_id, month, platform_id, fixed_on, expected, counted, diff, transaction_id)
    values (p_pocket, p_month, v_platform, p_fixed_on, v_expected, v_counted, v_diff, v_tx);
    v_total := v_total + v_diff;
  end loop;

  insert into public.month_closings (pocket_id, month, fixed_on, note)
  values (p_pocket, p_month, p_fixed_on, nullif(trim(p_note), ''))
  on conflict (pocket_id, month) do update
    set fixed_on = excluded.fixed_on, note = coalesce(excluded.note, public.month_closings.note),
        closed_by = auth.uid(), created_at = now();

  return v_total;
end;
$$;

grant execute on function public.fix_month_balances(uuid, date, date, jsonb, text) to authenticated;
