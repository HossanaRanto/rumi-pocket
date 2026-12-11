-- Debt repayment plans, and debt movements that don't touch any platform balance.

-- How a debt is paid back.
--   flexible:      no schedule (an optional due date still applies)
--   fixed:         the same amount every month
--   percent:       a percentage of the total every month
--   installments:  the total split evenly over a number of months
create type public.repay_method as enum ('flexible', 'fixed', 'percent', 'installments');

alter table public.debts
  add column repay_method public.repay_method not null default 'flexible',
  add column repay_amount numeric(18, 2) check (repay_amount > 0),
  add column repay_percent numeric(5, 2) check (repay_percent > 0 and repay_percent <= 100),
  add column repay_months int check (repay_months between 1 and 600),
  -- First scheduled payment; the next ones fall on the same day of each following month.
  add column repay_start date;

alter table public.debts add constraint debts_repay_plan_check check (
  case repay_method
    when 'fixed' then repay_amount is not null and repay_start is not null
    when 'percent' then repay_percent is not null and repay_start is not null
    when 'installments' then repay_months is not null and repay_start is not null
    else true
  end
);

-- A repayment can now be recorded without moving money on a platform
-- ("Add to balance" unticked: the money was already spent, or moved outside the app).
-- Such rows have no platform; their amount is in the debt's currency.
alter table public.transactions drop constraint transactions_check;
alter table public.transactions add constraint transactions_platform_check check (
  platform_id is not null
  or (debt_id is not null and kind in ('expense', 'debt_repaid', 'debt_collected'))
);
