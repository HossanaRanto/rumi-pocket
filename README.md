# Rumi Pocket

Personal money tracking across platforms (cash, MVola, Payoneer, bank accounts…) and currencies.
Next.js 16 + Supabase (Postgres, Auth, row level security) + Fluent UI React v9.

## What it does

- **Accounts**: sign up, sign in, sign out, forgot / reset password, change name, password and profile picture
  (stored in the Supabase Storage bucket `avatars`, cropped to a square WebP in the browser before upload).
- **Pockets**: an account can own several pockets and be invited to others as **viewer** or **editor**
  (Pocket settings → People with access).
- **Platforms**: where money sits, each in its own currency, with a live balance.
  *Count balance* records the gap between what the app expects and what you really hold.
- **Transfers** between platforms with a manual exchange rate and an optional fee.
- **Transactions**: income and expenses, filtered by month and platform.
- **Expected payments**: money you're waiting for; mark it received (the amount can differ).
- **Budgets**: one per platform per month. Lines have a planned amount, a real amount (sum of
  its expenses) and optional planned sub-expenses. Can start from last month's plan.
  A line's amount is a limit you can use bit by bit: *Spend from this line* records each expense (what, how much,
  when) and shows what's left. Planned sub-expenses are taken out of that amount; only if they add up to more,
  or the line has no amount, is their sum used as the plan.
  *Unplanned expense* (or "Unplanned: add to this month's budget" when adding any expense) records spending
  nobody planned as its own line, planned at 0, so it's counted without inventing a plan first.
  Debt payments due that month on the budget's platform are counted as planned spending until they're paid,
  and the budget (and the Platforms page) shows the platform's balance *after planned payments*.
- **Categories** with sub-categories.
- **Debts** (borrowed / lent), linked to the budget line they paid for. Untick *Add to balance* when the money
  was already spent or moved outside the app, so platform balances stay right. A repayment plan (fixed amount
  each month, a percentage of the total each month, or split over a number of months) gives a schedule, the
  next payment, and whether you're behind or ahead; every payment is tracked with what's left after it.
  *Usually paid from* sets the platform a debt is repaid from, so its payments count in that platform's budget.
  "They paid an expense for me directly" counts as spending without moving a platform.
- **Colour picker** for platforms and categories: 24 colours, any colour from the system picker, or a hex code.
- **Cash this week**: weekly limit per cash platform, per-day allowance, a fast log form,
  a 12-week chart, and a weekly reminder to count your cash (shortfalls count as untracked spending).
- **Savings plan**: projects your everyday money day by day to the end of the month (expected payments,
  budget lines still to pay, debts due, usual daily spending) and tells you how much you can set aside
  *now* without ever dropping below a safety floor. It fills the emergency fund first, then splits the rest
  between savings and investment by your own percentages, and shows how much more becomes safe when each
  payment arrives. Mark platforms as *Savings* or *Investment* so their money is kept out of everyday spending.
- **Month-end fix**: once a month, enter what each platform really holds. The gap with what the app expects
  becomes one correction per platform (untracked spending, or money that was never recorded), dated on the
  month's last day, so the next month starts from true balances. Fixing a month again replaces its corrections.
  Past fixes show how much went untracked each month, and a notification reminds you from the 26th.
- **Monthly report** (page, PDF and PowerPoint): income, spending, what you kept and your savings rate, net worth
  by platform, spending by category, biggest expenses, cash week by week, every budget line against plan
  (unplanned and over-plan lines flagged), debt payments and schedules, money moved to savings and investment,
  how many months your savings cover, untracked money, a score out of 100 (saving, budget discipline, debts,
  tracking, safety net) and a list of concrete actions for next month. PDFs are built with `@react-pdf/renderer`,
  slides with `pptxgenjs` (native, editable charts and tables).
- **Notifications** (bell in the header): expected payments due soon or late, debt payments due or late (both
  ways), dated budget lines due or unpaid, budgets over plan or not covered by the balance, cash limits at 80%
  and 100%, platforms below zero, missing exchange rates, and being added to a pocket. They're worked out from
  your data each time; only what you've read is stored (`notification_reads`). Turn on *Also show them on this
  device* to get system notifications while the app is open.
- **Dashboard**: week / month / year with income, spending, what you kept, comparison with the
  previous period, spending by category, budgets, cash, upcoming payments and debts.

Totals are shown in the pocket's report currency (MGA by default) using rates you set in
Pocket settings → Exchange rates.

## Local development (Supabase in Docker)

Requirements: Node 20+, Docker running.

```bash
npm install
npx supabase start          # first run downloads the Docker images
```

Create `.env.local` from `.env.example` and fill it with the values printed by
`npx supabase status`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY from supabase status>
SUPABASE_SECRET_KEY=<SECRET_KEY from supabase status>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Locally the full `NEXT_PUBLIC_SUPABASE_URL` is used; for hosted Supabase set `NEXT_PUBLIC_SUPABASE_PROJECT_ID`
instead. When both are set, the URL wins. The legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` still works in place of
the publishable key.

```bash
npm run dev                 # http://localhost:3000
```

Local tools:

- Supabase Studio: http://127.0.0.1:54323
- Mailpit (sign-up and password-reset emails land here): http://127.0.0.1:54324

Useful commands:

```bash
npx supabase db reset                                              # re-run migrations on an empty DB
npx supabase migration new <name>                                  # new SQL migration
npx supabase gen types typescript --local > src/lib/database.types.ts  # refresh DB types
```

## Production (hosted Supabase)

1. Create a project on supabase.com.
2. Link and push the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
3. In the dashboard → Authentication → URL Configuration: set **Site URL** to your app's URL and add
   `https://<your-domain>/auth/callback` to **Redirect URLs**.
4. Set up custom SMTP (Authentication → Emails) so reset emails are delivered reliably.
5. Deploy the Next.js app (Vercel or any Node host) with:
   - `NEXT_PUBLIC_SUPABASE_PROJECT_ID`: Project Settings → General → Project ID (the app uses
     `https://<project id>.supabase.co`; set `NEXT_PUBLIC_SUPABASE_URL` instead only for a custom domain)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Project Settings → API Keys → Publishable key (`sb_publishable_…`)
   - `SUPABASE_SECRET_KEY`: Project Settings → API Keys → Secret keys (`sb_secret_…`). Server only:
     never prefix it with `NEXT_PUBLIC_`. It bypasses row-level security and is only used by
     `createAdminClient()` in `src/lib/supabase/admin.ts`.
   - `NEXT_PUBLIC_SITE_URL=https://<your-domain>`
   Optional: `NEXT_PUBLIC_TIME_ZONE` (defaults to `Indian/Antananarivo`) decides what "today" and
   "this week" mean.

### Migrations on Vercel deploys

Production deployments apply new migrations before building: Vercel runs the `vercel-build` script
(`node scripts/migrate.mjs && next build`), which runs `supabase db push` against the hosted database.

- Only when `VERCEL_ENV=production`. Preview builds share the production database, so they never migrate it.
- Connection string: `SUPABASE_DB_URL` (Supabase → **Connect** → **Session pooler**, port 5432; Vercel's build
  machines only have IPv4, so not the direct `db.<ref>.supabase.co` address), or `POSTGRES_URL_NON_POOLING`
  if the Vercel ↔ Supabase integration added it. Set it for the **Production** environment only.
- It refuses a URL that doesn't belong to `NEXT_PUBLIC_SUPABASE_PROJECT_ID`.
- Each migration runs in its own transaction. If one fails the build stops and the live site keeps the previous
  version.
- Already-applied migrations are skipped using `supabase_migrations.schema_migrations`, so migrations run by
  hand in the SQL editor must be recorded there (the paste-ready files do this).
- Run it by hand with `FORCE_DB_MIGRATE=1 SUPABASE_DB_URL=… npm run db:migrate`.

## How the data fits together

- `supabase/migrations/` holds the whole schema. Every table carries `pocket_id`; RLS lets
  members read and owners/editors write. Sharing goes through the `share_pocket` function.
- Balances are never stored: `platform_balances` = opening balance + sum of transactions.
- Amounts are signed (positive in, negative out) in the platform's currency.
- A transfer is one `transfers` row plus two (or three, with a fee) transactions, created atomically
  by `create_transfer`.
- Reports treat transfers and debt movements as moves, not spending or income. Spending =
  expenses + transfer fees + shortfalls found when counting.
