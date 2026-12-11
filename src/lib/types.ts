export type Role = "owner" | "editor" | "viewer";
export type PlatformKind = "bank" | "mobile_money" | "online" | "cash" | "other";
export type PlatformPurpose = "spending" | "savings" | "investment";
export type TxKind =
  | "income"
  | "expense"
  | "transfer_out"
  | "transfer_in"
  | "transfer_fee"
  | "adjustment"
  | "debt_received"
  | "debt_given"
  | "debt_repaid"
  | "debt_collected";

export type PocketSummary = { id: string; name: string; baseCurrency: string; role: Role };

export type Platform = {
  id: string;
  name: string;
  kind: PlatformKind;
  currency: string;
  openingBalance: number;
  weeklyLimit: number | null;
  color: string;
  archived: boolean;
  purpose: PlatformPurpose;
  balance: number;
};

export type Category = {
  id: string;
  parentId: string | null;
  name: string;
  kind: "expense" | "income";
  color: string;
};

export type Tx = {
  id: string;
  platformId: string | null;
  kind: TxKind;
  amount: number;
  occurredOn: string;
  description: string | null;
  categoryId: string | null;
  budgetItemId: string | null;
  transferId: string | null;
  debtId: string | null;
  debtAmount: number | null;
};

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export const PLATFORM_KIND_LABEL: Record<PlatformKind, string> = {
  bank: "Bank account",
  mobile_money: "Mobile money",
  online: "Online account",
  cash: "Cash",
  other: "Other",
};

export const PLATFORM_PURPOSE_LABEL: Record<PlatformPurpose, string> = {
  spending: "Everyday spending",
  savings: "Savings",
  investment: "Investment",
};

export const TX_KIND_LABEL: Record<TxKind, string> = {
  income: "Income",
  expense: "Expense",
  transfer_out: "Transfer out",
  transfer_in: "Transfer in",
  transfer_fee: "Transfer fee",
  adjustment: "Adjustment",
  debt_received: "Borrowed",
  debt_given: "Lent",
  debt_repaid: "Debt repayment",
  debt_collected: "Debt collected",
};

/**
 * Report rules. Transfers move money, debts borrow or settle it: neither is
 * spending or income. Spending = expenses, transfer fees and money that went
 * missing when you counted a platform (negative adjustment).
 */
export function isSpending(t: { kind: TxKind; amount: number }) {
  return t.kind === "expense" || t.kind === "transfer_fee" || (t.kind === "adjustment" && t.amount < 0);
}
export function isIncome(t: { kind: TxKind; amount: number }) {
  return t.kind === "income";
}
