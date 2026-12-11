"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parsePlan } from "@/lib/debtSchedule";
import { formatAmount, parseAmount } from "@/lib/money";
import type { PlatformKind, PlatformPurpose, Result, Role } from "@/lib/types";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optStr = (fd: FormData, k: string) => str(fd, k) || null;
const date = (fd: FormData, k = "date") => {
  const v = str(fd, k);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const currency = (v: string) => v.trim().toUpperCase();
const isCurrency = (v: string) => /^[A-Z]{3,5}$/.test(v);
/** A #rrggbb colour from the colour picker, or the fallback. */
const hexColor = (v: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);

function fail(error: unknown): Result<never> {
  const msg =
    typeof error === "object" && error && "message" in error ? String((error as { message: string }).message) : String(error);
  if (/row-level security|permission denied/i.test(msg)) return { ok: false, error: "You can only view this pocket. Ask the owner for editor access." };
  return { ok: false, error: msg };
}

function done(pocketId: string, data?: unknown): Result<unknown> {
  revalidatePath(`/p/${pocketId}`, "layout");
  return { ok: true, data };
}

async function db() {
  return createClient();
}

// ---------------------------------------------------------------------------
// Pockets & sharing
// ---------------------------------------------------------------------------
export async function createPocket(fd: FormData): Promise<Result<string>> {
  const name = str(fd, "name");
  const base = currency(str(fd, "baseCurrency") || "MGA");
  if (!name) return { ok: false, error: "Give the pocket a name." };
  if (!isCurrency(base)) return { ok: false, error: "Use a currency code like MGA, EUR or USD." };
  const supabase = await db();
  const { data: claims } = await supabase.auth.getClaims();
  const { data, error } = await supabase
    .from("pockets")
    .insert({ name, base_currency: base, owner_id: claims!.claims.sub })
    .select("id")
    .single();
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true, data: data.id };
}

export async function updatePocket(pocketId: string, fd: FormData): Promise<Result> {
  const name = str(fd, "name");
  const base = currency(str(fd, "baseCurrency"));
  if (!name) return { ok: false, error: "Give the pocket a name." };
  if (!isCurrency(base)) return { ok: false, error: "Use a currency code like MGA, EUR or USD." };
  const supabase = await db();
  const { error } = await supabase.from("pockets").update({ name, base_currency: base }).eq("id", pocketId);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deletePocket(pocketId: string): Promise<Result> {
  const supabase = await db();
  const { error, count } = await supabase.from("pockets").delete({ count: "exact" }).eq("id", pocketId);
  if (error) return fail(error);
  if (!count) return { ok: false, error: "Only the owner can delete this pocket." };
  revalidatePath("/", "layout");
  redirect("/pockets");
}

export async function sharePocket(pocketId: string, fd: FormData): Promise<Result> {
  const email = str(fd, "email");
  const role = str(fd, "role") as Role;
  if (!email) return { ok: false, error: "Enter the email of their Rumi Pocket account." };
  if (role !== "editor" && role !== "viewer") return { ok: false, error: "Pick editor or viewer." };
  const supabase = await db();
  const { error } = await supabase.rpc("share_pocket", { p_pocket: pocketId, p_email: email, p_role: role });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function setMemberRole(pocketId: string, userId: string, role: Role): Promise<Result> {
  if (role === "owner") return { ok: false, error: "A pocket has a single owner." };
  const supabase = await db();
  const { error } = await supabase.from("pocket_members").update({ role }).eq("pocket_id", pocketId).eq("user_id", userId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function removeMember(pocketId: string, userId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("pocket_members").delete().eq("pocket_id", pocketId).eq("user_id", userId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function leavePocket(pocketId: string): Promise<Result> {
  const supabase = await db();
  const { data: claims } = await supabase.auth.getClaims();
  const { error } = await supabase.from("pocket_members").delete().eq("pocket_id", pocketId).eq("user_id", claims!.claims.sub);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  redirect("/pockets");
}

export async function setExchangeRate(pocketId: string, fd: FormData): Promise<Result> {
  const cur = currency(str(fd, "currency"));
  const rate = Number(str(fd, "rate").replace(/\s/g, "").replace(",", "."));
  if (!isCurrency(cur)) return { ok: false, error: "Use a currency code like EUR or USD." };
  if (!Number.isFinite(rate) || rate <= 0) return { ok: false, error: "Enter a rate above zero." };
  const supabase = await db();
  const { error } = await supabase
    .from("exchange_rates")
    .upsert({ pocket_id: pocketId, currency: cur, rate_to_base: rate, updated_at: new Date().toISOString() });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteExchangeRate(pocketId: string, cur: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("exchange_rates").delete().eq("pocket_id", pocketId).eq("currency", cur);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Platforms
// ---------------------------------------------------------------------------
const KINDS: PlatformKind[] = ["bank", "mobile_money", "online", "cash", "other"];
const PURPOSES: PlatformPurpose[] = ["spending", "savings", "investment"];

function platformFields(fd: FormData) {
  const name = str(fd, "name");
  const kind = str(fd, "kind") as PlatformKind;
  const cur = currency(str(fd, "currency"));
  const limitRaw = str(fd, "weeklyLimit");
  const weeklyLimit = limitRaw ? parseAmount(limitRaw) : null;
  if (!name) return { error: "Give the platform a name." };
  if (!KINDS.includes(kind)) return { error: "Pick a platform type." };
  if (!isCurrency(cur)) return { error: "Use a currency code like MGA, EUR or USD." };
  if (weeklyLimit != null && weeklyLimit < 0) return { error: "The weekly limit can't be negative." };
  const purpose = (str(fd, "purpose") || "spending") as PlatformPurpose;
  if (!PURPOSES.includes(purpose)) return { error: "Pick what this platform is for." };
  return {
    row: { name, kind, currency: cur, purpose, weekly_limit: kind === "cash" ? weeklyLimit : null, color: hexColor(str(fd, "color"), "#0f6cbd") },
  };
}

export async function createPlatform(pocketId: string, fd: FormData): Promise<Result> {
  const f = platformFields(fd);
  if (!f.row) return { ok: false, error: f.error! };
  const opening = parseAmount(fd.get("openingBalance")) ?? 0;
  const supabase = await db();
  const { error } = await supabase.from("platforms").insert({ ...f.row, pocket_id: pocketId, opening_balance: opening });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function updatePlatform(pocketId: string, platformId: string, fd: FormData): Promise<Result> {
  const f = platformFields(fd);
  if (!f.row) return { ok: false, error: f.error! };
  const supabase = await db();
  const opening = parseAmount(fd.get("openingBalance"));
  const { error } = await supabase
    .from("platforms")
    .update({ ...f.row, ...(opening != null ? { opening_balance: opening } : {}) })
    .eq("id", platformId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function setPlatformArchived(pocketId: string, platformId: string, archived: boolean): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("platforms").update({ archived }).eq("id", platformId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deletePlatform(pocketId: string, platformId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("platforms").delete().eq("id", platformId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

/** Count the money actually held (mostly for cash) and record the difference. */
export async function reconcilePlatform(pocketId: string, platformId: string, fd: FormData): Promise<Result<number>> {
  const counted = parseAmount(fd.get("counted"));
  const d = date(fd);
  if (counted == null) return { ok: false, error: "Enter how much you counted." };
  if (!d) return { ok: false, error: "Pick a date." };
  const supabase = await db();
  const { data, error } = await supabase.rpc("reconcile_platform", {
    p_platform: platformId,
    p_counted: counted,
    p_occurred_on: d,
    p_note: str(fd, "note"),
  });
  if (error) return fail(error);
  return done(pocketId, Number(data)) as Result<number>;
}

// ---------------------------------------------------------------------------
// Transactions (income / expense)
// ---------------------------------------------------------------------------
export async function saveTransaction(pocketId: string, txId: string | null, fd: FormData): Promise<Result> {
  const kind = str(fd, "kind");
  const amount = parseAmount(fd.get("amount"));
  const d = date(fd);
  const platformId = str(fd, "platformId");
  if (kind !== "income" && kind !== "expense") return { ok: false, error: "Pick income or expense." };
  if (!amount || amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  if (!d) return { ok: false, error: "Pick a date." };
  if (!platformId) return { ok: false, error: "Pick the platform the money moved on." };

  const supabase = await db();
  let budgetItemId = kind === "expense" ? optStr(fd, "budgetItemId") : null;
  if (budgetItemId === UNPLANNED) {
    // Not planned: add it to that month's budget for the platform as its own line, planned at 0.
    const made = await addUnplannedLine(pocketId, platformId, d, optStr(fd, "description"), optStr(fd, "categoryId"));
    if (!made.ok) return made;
    budgetItemId = made.data ?? null;
  }
  if (budgetItemId) {
    const check = await checkBudgetCurrency(budgetItemId, platformId);
    if (check) return { ok: false, error: check };
  }
  const row = {
    pocket_id: pocketId,
    platform_id: platformId,
    kind: kind as "income" | "expense",
    amount: kind === "income" ? amount : -amount,
    occurred_on: d,
    description: optStr(fd, "description"),
    category_id: optStr(fd, "categoryId"),
    budget_item_id: budgetItemId,
  };
  const { error } = txId ? await supabase.from("transactions").update(row).eq("id", txId) : await supabase.from("transactions").insert(row);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteTransaction(pocketId: string, txId: string): Promise<Result> {
  const supabase = await db();
  const { data: tx } = await supabase.from("transactions").select("transfer_id, expected_payment_id").eq("id", txId).single();
  if (tx?.transfer_id) {
    const { error } = await supabase.from("transfers").delete().eq("id", tx.transfer_id);
    if (error) return fail(error);
    return done(pocketId) as Result;
  }
  const { error } = await supabase.from("transactions").delete().eq("id", txId);
  if (error) return fail(error);
  if (tx?.expected_payment_id) {
    await supabase.from("expected_payments").update({ status: "pending" }).eq("id", tx.expected_payment_id);
  }
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Transfers
// ---------------------------------------------------------------------------
export async function createTransfer(pocketId: string, fd: FormData): Promise<Result> {
  const from = str(fd, "fromId");
  const to = str(fd, "toId");
  const fromAmount = parseAmount(fd.get("fromAmount"));
  const toAmount = parseAmount(fd.get("toAmount"));
  const fee = parseAmount(fd.get("fee")) ?? 0;
  const d = date(fd);
  if (!from || !to) return { ok: false, error: "Pick both platforms." };
  if (from === to) return { ok: false, error: "Pick two different platforms." };
  if (!fromAmount || fromAmount <= 0) return { ok: false, error: "Enter the amount that leaves the first platform." };
  if (!toAmount || toAmount <= 0) return { ok: false, error: "Enter the amount that arrives." };
  if (fee < 0) return { ok: false, error: "The fee can't be negative." };
  if (!d) return { ok: false, error: "Pick a date." };
  const supabase = await db();
  const { error } = await supabase.rpc("create_transfer", {
    p_pocket: pocketId,
    p_from: from,
    p_to: to,
    p_from_amount: fromAmount,
    p_to_amount: toAmount,
    p_fee: fee,
    p_occurred_on: d,
    p_note: str(fd, "note"),
  });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteTransfer(pocketId: string, transferId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("transfers").delete().eq("id", transferId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function saveCategory(pocketId: string, categoryId: string | null, fd: FormData): Promise<Result> {
  const name = str(fd, "name");
  const kind = str(fd, "kind") as "expense" | "income";
  const parentId = optStr(fd, "parentId");
  if (!name) return { ok: false, error: "Give the category a name." };
  if (kind !== "expense" && kind !== "income") return { ok: false, error: "Pick expense or income." };
  const supabase = await db();
  const row = { pocket_id: pocketId, name, kind, parent_id: parentId, color: hexColor(str(fd, "color"), "#616161") };
  const { error } = categoryId
    ? await supabase.from("categories").update(row).eq("id", categoryId)
    : await supabase.from("categories").insert(row);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteCategory(pocketId: string, categoryId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("categories").delete().eq("id", categoryId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------
const UNPLANNED = "unplanned";

/** Create a 0-planned line for an expense nobody planned, in the platform's budget for that month (made if missing). */
async function addUnplannedLine(pocketId: string, platformId: string, day: string, description: string | null, categoryId: string | null): Promise<Result<string>> {
  const supabase = await db();
  const month = day.slice(0, 8) + "01";
  let { data: budget } = await supabase.from("budgets").select("id").eq("platform_id", platformId).eq("month", month).maybeSingle();
  if (!budget) {
    const { data, error } = await supabase.from("budgets").insert({ pocket_id: pocketId, platform_id: platformId, month }).select("id").single();
    if (error) return fail(error);
    budget = data;
  }
  let name = description?.trim();
  if (!name && categoryId) {
    const { data: cat } = await supabase.from("categories").select("name").eq("id", categoryId).single();
    name = cat?.name;
  }
  const { data: item, error } = await supabase
    .from("budget_items")
    .insert({ pocket_id: pocketId, budget_id: budget.id, name: name || "Unplanned expense", planned_amount: 0, category_id: categoryId })
    .select("id")
    .single();
  if (error) return fail(error);
  return { ok: true, data: item.id };
}

async function checkBudgetCurrency(budgetItemId: string, platformId: string): Promise<string | null> {
  const supabase = await db();
  const { data: item } = await supabase.from("budget_items").select("budgets (platforms (currency, name))").eq("id", budgetItemId).single();
  const { data: platform } = await supabase.from("platforms").select("currency").eq("id", platformId).single();
  const budgetCurrency = item?.budgets?.platforms?.currency;
  if (budgetCurrency && platform && budgetCurrency !== platform.currency) {
    return `This budget is in ${budgetCurrency}. Pay it from a ${budgetCurrency} platform, or transfer the money first.`;
  }
  return null;
}

export async function createBudget(pocketId: string, fd: FormData): Promise<Result<string>> {
  const platformId = str(fd, "platformId");
  const month = str(fd, "month");
  if (!platformId) return { ok: false, error: "Pick the platform this budget is paid from." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "Pick a month." };
  const supabase = await db();
  const { data, error } = await supabase
    .from("budgets")
    .insert({ pocket_id: pocketId, platform_id: platformId, month: `${month}-01`, note: optStr(fd, "note") })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "This platform already has a budget for that month." };
    return fail(error);
  }

  // Optionally start from the previous month's plan.
  const copyFrom = optStr(fd, "copyFrom");
  if (copyFrom) {
    const { data: items } = await supabase.from("budget_items").select("*").eq("budget_id", copyFrom).order("sort_order");
    const parents = (items ?? []).filter((i) => !i.parent_id);
    for (const p of parents) {
      const { data: np } = await supabase
        .from("budget_items")
        .insert({ pocket_id: pocketId, budget_id: data.id, name: p.name, category_id: p.category_id, planned_amount: p.planned_amount, sort_order: p.sort_order })
        .select("id")
        .single();
      const subs = (items ?? []).filter((i) => i.parent_id === p.id);
      if (np && subs.length) {
        await supabase.from("budget_items").insert(
          subs.map((sub) => ({
            pocket_id: pocketId,
            budget_id: data.id,
            parent_id: np.id,
            name: sub.name,
            category_id: sub.category_id,
            planned_amount: sub.planned_amount,
            sort_order: sub.sort_order,
          })),
        );
      }
    }
  }
  return done(pocketId, data.id) as Result<string>;
}

export async function deleteBudget(pocketId: string, budgetId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("budgets").delete().eq("id", budgetId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function saveBudgetItem(pocketId: string, budgetId: string, itemId: string | null, fd: FormData): Promise<Result> {
  const name = str(fd, "name");
  const planned = parseAmount(fd.get("planned")) ?? 0;
  if (!name) return { ok: false, error: "Name the expense." };
  if (planned < 0) return { ok: false, error: "The planned amount can't be negative." };
  const supabase = await db();
  const row = {
    pocket_id: pocketId,
    budget_id: budgetId,
    parent_id: optStr(fd, "parentId"),
    name,
    planned_amount: planned,
    category_id: optStr(fd, "categoryId"),
    planned_on: date(fd, "plannedOn"),
  };
  const { error } = itemId ? await supabase.from("budget_items").update(row).eq("id", itemId) : await supabase.from("budget_items").insert(row);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteBudgetItem(pocketId: string, itemId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("budget_items").delete().eq("id", itemId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Expected payments
// ---------------------------------------------------------------------------
export async function saveExpectedPayment(pocketId: string, id: string | null, fd: FormData): Promise<Result> {
  const title = str(fd, "title");
  const amount = parseAmount(fd.get("amount"));
  const d = date(fd);
  const platformId = str(fd, "platformId");
  if (!title) return { ok: false, error: "Say what the payment is for." };
  if (!amount || amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  if (!d) return { ok: false, error: "Pick the date you expect it." };
  if (!platformId) return { ok: false, error: "Pick the platform it will arrive on." };
  const supabase = await db();
  const row = {
    pocket_id: pocketId,
    platform_id: platformId,
    title,
    payer: optStr(fd, "payer"),
    amount,
    expected_on: d,
    category_id: optStr(fd, "categoryId"),
    note: optStr(fd, "note"),
  };
  const { error } = id ? await supabase.from("expected_payments").update(row).eq("id", id) : await supabase.from("expected_payments").insert(row);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function receiveExpectedPayment(pocketId: string, id: string, fd: FormData): Promise<Result> {
  const amount = parseAmount(fd.get("amount"));
  const d = date(fd);
  if (!amount || amount <= 0) return { ok: false, error: "Enter the amount you received." };
  if (!d) return { ok: false, error: "Pick the date it arrived." };
  const supabase = await db();
  const { error } = await supabase.rpc("receive_expected_payment", { p_id: id, p_amount: amount, p_occurred_on: d });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function setExpectedStatus(pocketId: string, id: string, status: "pending" | "cancelled"): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("expected_payments").update({ status }).eq("id", id).neq("status", "received");
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteExpectedPayment(pocketId: string, id: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("expected_payments").delete().eq("id", id);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Debts
// ---------------------------------------------------------------------------
const isOn = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

/** Repayment plan fields from a debt form, validated. */
function planFields(fd: FormData, principal: number): { error: string } | { row: Record<string, unknown> } {
  const monthsRaw = str(fd, "repayMonths");
  const parsed = parsePlan(
    {
      method: str(fd, "repayMethod") || "flexible",
      amount: parseAmount(fd.get("repayAmount")),
      percent: parseAmount(fd.get("repayPercent")),
      months: monthsRaw ? Number(monthsRaw) : null,
      start: date(fd, "repayStart"),
    },
    principal,
  );
  if ("error" in parsed) return parsed;
  const pl = parsed.plan;
  return {
    row: {
      repay_method: pl.method,
      repay_amount: pl.amount,
      repay_percent: pl.percent,
      repay_months: pl.months,
      repay_start: pl.start,
      // A schedule decides when it ends; a due date only applies without one.
      due_on: pl.method === "flexible" ? date(fd, "dueOn") : null,
      repay_platform_id: optStr(fd, "repayPlatformId"),
    },
  };
}

/** The repayment platform must hold the debt's currency. */
async function checkRepayPlatform(supabase: Awaited<ReturnType<typeof db>>, platformId: unknown, cur: string): Promise<string | null> {
  if (!platformId) return null;
  const { data: p } = await supabase.from("platforms").select("currency, name").eq("id", String(platformId)).single();
  if (p && p.currency !== cur) return `${p.name} holds ${p.currency}; this debt is in ${cur}. Pick a ${cur} platform to pay from.`;
  return null;
}

export async function createDebt(pocketId: string, fd: FormData): Promise<Result> {
  const direction = str(fd, "direction") as "borrowed" | "lent";
  const counterparty = str(fd, "counterparty");
  const principal = parseAmount(fd.get("principal"));
  const cur = currency(str(fd, "currency"));
  const started = date(fd, "startedOn");
  // "Add to balance": the money arrived on (or left) one of my platforms.
  // Unticked: the money was already used, or moved outside the app.
  const addToBalance = isOn(fd, "addToBalance");
  const paidExpense = !addToBalance && direction === "borrowed" && isOn(fd, "paidExpense");
  const platformId = optStr(fd, "platformId");
  const budgetItemId = optStr(fd, "budgetItemId");
  if (direction !== "borrowed" && direction !== "lent") return { ok: false, error: "Pick borrowed or lent." };
  if (!counterparty) return { ok: false, error: "Who is it with?" };
  if (!principal || principal <= 0) return { ok: false, error: "Enter an amount above zero." };
  if (!isCurrency(cur)) return { ok: false, error: "Use a currency code like MGA, EUR or USD." };
  if (!started) return { ok: false, error: "Pick the start date." };
  if (addToBalance && !platformId) return { ok: false, error: "Pick the platform, or untick \"Add to balance\"." };
  const plan = planFields(fd, principal);
  if ("error" in plan) return { ok: false, error: plan.error };

  const supabase = await db();
  if (addToBalance && platformId) {
    const { data: p } = await supabase.from("platforms").select("currency").eq("id", platformId).single();
    if (p && p.currency !== cur) return { ok: false, error: `That platform holds ${p.currency}; the debt is in ${cur}. Pick a ${cur} platform.` };
  }
  if (!plan.row.repay_platform_id && addToBalance && platformId) plan.row.repay_platform_id = platformId;
  const repayError = await checkRepayPlatform(supabase, plan.row.repay_platform_id, cur);
  if (repayError) return { ok: false, error: repayError };

  const { data: debt, error } = await supabase
    .from("debts")
    .insert({
      pocket_id: pocketId,
      direction,
      counterparty,
      principal,
      currency: cur,
      started_on: started,
      note: optStr(fd, "note"),
      budget_item_id: budgetItemId,
      ...plan.row,
    })
    .select("id")
    .single();
  if (error) return fail(error);

  if (addToBalance && platformId) {
    const { error: e2 } = await supabase.from("transactions").insert({
      pocket_id: pocketId,
      platform_id: platformId,
      kind: direction === "borrowed" ? "debt_received" : "debt_given",
      amount: direction === "borrowed" ? principal : -principal,
      occurred_on: started,
      description: direction === "borrowed" ? `Borrowed from ${counterparty}` : `Lent to ${counterparty}`,
      debt_id: debt.id,
    });
    if (e2) {
      await supabase.from("debts").delete().eq("id", debt.id);
      return fail(e2);
    }
  } else if (paidExpense) {
    // The lender paid an expense for you: it counts as spending, no platform moves.
    const { error: e2 } = await supabase.from("transactions").insert({
      pocket_id: pocketId,
      platform_id: null,
      kind: "expense",
      amount: -principal,
      occurred_on: started,
      description: `Paid by ${counterparty}`,
      debt_id: debt.id,
      budget_item_id: budgetItemId,
      category_id: optStr(fd, "categoryId"),
    });
    if (e2) {
      await supabase.from("debts").delete().eq("id", debt.id);
      return fail(e2);
    }
  }
  return done(pocketId) as Result;
}

export async function updateDebt(pocketId: string, debtId: string, fd: FormData): Promise<Result> {
  const counterparty = str(fd, "counterparty");
  const principal = parseAmount(fd.get("principal"));
  if (!counterparty) return { ok: false, error: "Who is it with?" };
  if (!principal || principal <= 0) return { ok: false, error: "Enter an amount above zero." };
  const plan = planFields(fd, principal);
  if ("error" in plan) return { ok: false, error: plan.error };
  const supabase = await db();
  const { data: current } = await supabase.from("debts").select("currency").eq("id", debtId).single();
  const repayError = await checkRepayPlatform(supabase, plan.row.repay_platform_id, current?.currency ?? "");
  if (repayError) return { ok: false, error: repayError };
  const { error } = await supabase
    .from("debts")
    .update({
      counterparty,
      principal,
      note: optStr(fd, "note"),
      budget_item_id: optStr(fd, "budgetItemId"),
      ...plan.row,
    })
    .eq("id", debtId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function recordDebtPayment(pocketId: string, debtId: string, fd: FormData): Promise<Result<{ settled: boolean }>> {
  // "Add to balance" ticked: the money moves on a platform. Unticked: only the debt goes down.
  const onBalance = isOn(fd, "addToBalance");
  const platformId = optStr(fd, "platformId");
  const amount = parseAmount(fd.get("amount"));
  const debtAmountRaw = parseAmount(fd.get("debtAmount"));
  const d = date(fd);
  if (onBalance && !platformId) return { ok: false, error: "Pick the platform the money moved on, or untick \"Add to balance\"." };
  if (!amount || amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  if (!d) return { ok: false, error: "Pick a date." };
  const supabase = await db();
  const [{ data: debt }, { data: bal }] = await Promise.all([
    supabase.from("debts").select("direction, counterparty, currency").eq("id", debtId).single(),
    supabase.from("debt_balances").select("remaining").eq("debt_id", debtId).single(),
  ]);
  if (!debt) return { ok: false, error: "Debt not found." };

  let platformCurrency = debt.currency;
  if (onBalance) {
    const { data: platform } = await supabase.from("platforms").select("currency").eq("id", platformId!).single();
    if (!platform) return { ok: false, error: "Platform not found." };
    platformCurrency = platform.currency;
  }
  const debtAmount = platformCurrency === debt.currency ? amount : debtAmountRaw;
  if (!debtAmount || debtAmount <= 0) return { ok: false, error: `Enter how much of the debt (${debt.currency}) this settles.` };
  const remaining = Number(bal?.remaining ?? 0);
  if (debtAmount > remaining + 0.005)
    return { ok: false, error: `That's more than what's left (${formatAmount(remaining, debt.currency)}).` };

  const repay = debt.direction === "borrowed";
  const { error } = await supabase.from("transactions").insert({
    pocket_id: pocketId,
    platform_id: onBalance ? platformId : null,
    kind: repay ? "debt_repaid" : "debt_collected",
    // Without a platform the amount is in the debt's currency; balances don't change.
    amount: repay ? -amount : amount,
    debt_amount: debtAmount,
    occurred_on: d,
    description: optStr(fd, "note") ?? (repay ? `Repaid ${debt.counterparty}` : `${debt.counterparty} paid back`),
    debt_id: debtId,
  });
  if (error) return fail(error);

  // Paid in full: move it to "Settled".
  const settled = remaining - debtAmount <= 0.005;
  if (settled) await supabase.from("debts").update({ closed: true }).eq("id", debtId);
  return done(pocketId, { settled }) as Result<{ settled: boolean }>;
}

export async function setDebtClosed(pocketId: string, debtId: string, closed: boolean): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("debts").update({ closed }).eq("id", debtId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function deleteDebt(pocketId: string, debtId: string): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.from("debts").delete().eq("id", debtId);
  if (error) return fail(error);
  return done(pocketId) as Result;
}

export async function setWeeklyLimit(pocketId: string, platformId: string, fd: FormData): Promise<Result> {
  const raw = str(fd, "weeklyLimit");
  const limit = raw ? parseAmount(raw) : null;
  if (limit != null && limit < 0) return { ok: false, error: "The limit can't be negative." };
  const supabase = await db();
  const { error } = await supabase.from("platforms").update({ weekly_limit: limit }).eq("id", platformId).eq("kind", "cash");
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Savings plan
// ---------------------------------------------------------------------------
export async function savePlanSettings(pocketId: string, fd: FormData): Promise<Result> {
  const floorRaw = str(fd, "safetyFloor");
  const safetyFloor = floorRaw ? parseAmount(floorRaw) : null;
  const pct = (key: string) => Number(str(fd, key).replace(",", "."));
  const saveGoal = pct("saveGoalPct");
  const investShare = pct("investSharePct");
  const months = pct("emergencyMonths");
  if (safetyFloor != null && safetyFloor < 0) return { ok: false, error: "The safety floor can't be negative." };
  if (!(saveGoal >= 0 && saveGoal <= 100)) return { ok: false, error: "The savings goal must be between 0 and 100%." };
  if (!(investShare >= 0 && investShare <= 100)) return { ok: false, error: "The investment share must be between 0 and 100%." };
  if (!(months >= 0 && months <= 24)) return { ok: false, error: "The emergency fund must be between 0 and 24 months." };
  const supabase = await db();
  const { error } = await supabase.from("pocket_plans").upsert({
    pocket_id: pocketId,
    safety_floor: safetyFloor,
    save_goal_pct: saveGoal,
    invest_share_pct: investShare,
    emergency_months: months,
    updated_at: new Date().toISOString(),
  });
  if (error) return fail(error);
  return done(pocketId) as Result;
}

// ---------------------------------------------------------------------------
// Month-end balance fix
// ---------------------------------------------------------------------------
export async function fixMonthBalances(pocketId: string, fd: FormData): Promise<Result<number>> {
  const month = date(fd, "month");
  const fixedOn = date(fd);
  if (!month || !month.endsWith("-01")) return { ok: false, error: "Pick the month to fix." };
  if (!fixedOn) return { ok: false, error: "Pick the date of the fix." };
  const counts: { platform_id: string; counted: number }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("counted:") || typeof v !== "string" || !v.trim()) continue;
    const n = parseAmount(v);
    if (n == null) return { ok: false, error: "One of the real balances isn't a number." };
    counts.push({ platform_id: k.slice("counted:".length), counted: n });
  }
  if (!counts.length) return { ok: false, error: "Enter the real balance of at least one platform." };
  const supabase = await db();
  const { data, error } = await supabase.rpc("fix_month_balances", {
    p_pocket: pocketId,
    p_month: month,
    p_fixed_on: fixedOn,
    p_counts: counts,
    p_note: str(fd, "note"),
  });
  if (error) return fail(error);
  return done(pocketId, Number(data)) as Result<number>;
}
