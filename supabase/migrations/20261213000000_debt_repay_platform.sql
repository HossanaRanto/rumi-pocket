-- The platform a debt is usually repaid from (borrowed) or paid back to (lent).
-- Scheduled repayments then show up in that platform's monthly budget.
alter table public.debts
  add column repay_platform_id uuid references public.platforms (id) on delete set null;

-- The platform must belong to the debt's pocket.
create or replace function public.assert_debt_repay_platform()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.repay_platform_id is not null and not exists (
    select 1 from public.platforms where id = new.repay_platform_id and pocket_id = new.pocket_id
  ) then
    raise exception 'Platform belongs to another pocket';
  end if;
  return new;
end;
$$;
create trigger debt_repay_platform_same_pocket before insert or update of repay_platform_id on public.debts
  for each row execute function public.assert_debt_repay_platform();
