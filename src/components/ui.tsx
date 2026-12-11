"use client";

import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  MessageBar,
  MessageBarBody,
  Spinner,
  Text,
  Toast,
  ToastTitle,
  tokens,
  useToastController,
} from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { useState, useTransition } from "react";
import { todayISO } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { Category, Platform, Result } from "@/lib/types";
import { TOASTER_ID } from "./Providers";

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
const useLayout = makeStyles({
  header: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: "12px 24px",
    padding: "20px 0 20px",
  },
  titles: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  title: { margin: 0 },
  desc: { color: tokens.colorNeutralForeground3, maxWidth: "70ch" },
  actions: { display: "flex", flexWrap: "wrap", gap: "8px" },
  surface: {
    padding: "20px 24px",
    minWidth: 0,
    "@media (max-width: 520px)": { padding: "18px 18px" },
  },
  surfaceFlush: { padding: 0, overflow: "hidden" },
  surfaceHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    minHeight: "32px",
    marginBottom: "14px",
  },
  surfaceHeadFlush: { padding: "18px 24px 0", marginBottom: "8px" },
  empty: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    padding: "24px 0",
    color: tokens.colorNeutralForeground3,
  },
});

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  const s = useLayout();
  return (
    <div className={s.header}>
      <div className={s.titles}>
        <Text as="h1" size={700} weight="semibold" className={s.title}>
          {title}
        </Text>
        {description && <Text className={s.desc}>{description}</Text>}
      </div>
      {actions && <div className={s.actions}>{actions}</div>}
    </div>
  );
}

export function Surface({
  title,
  action,
  flush,
  className,
  children,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  flush?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const s = useLayout();
  return (
    <section className={mergeClasses("rp-glass rp-rise", s.surface, flush && s.surfaceFlush, className)}>
      {(title || action) && (
        <div className={mergeClasses(s.surfaceHead, flush && s.surfaceHeadFlush)}>
          {typeof title === "string" ? (
            <Text as="h2" size={500} weight="semibold" style={{ margin: 0, letterSpacing: "-0.01em" }}>
              {title}
            </Text>
          ) : (
            title
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  const s = useLayout();
  return (
    <div className={s.empty}>
      <Text>{children}</Text>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------
export function Amount({
  value,
  currency,
  sign,
  tone = "auto",
  size,
  weight,
}: {
  value: number | null;
  currency: string;
  sign?: boolean;
  tone?: "auto" | "neutral" | "muted";
  size?: 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;
  weight?: "regular" | "medium" | "semibold" | "bold";
}) {
  if (value == null) {
    return (
      <Text size={size} className="num" style={{ color: tokens.colorNeutralForeground4 }} title="Set an exchange rate in Pocket settings">
        no rate
      </Text>
    );
  }
  const color =
    tone === "muted"
      ? tokens.colorNeutralForeground3
      : tone === "neutral" || !sign
        ? undefined
        : value > 0
          ? tokens.colorPaletteGreenForeground1
          : value < 0
            ? tokens.colorNeutralForeground1
            : undefined;
  return (
    <Text size={size} weight={weight} className="num" style={{ color }}>
      {formatAmount(value, currency, { sign })}
    </Text>
  );
}

// ---------------------------------------------------------------------------
// Actions + toasts
// ---------------------------------------------------------------------------
export function useNotify() {
  const { dispatchToast } = useToastController(TOASTER_ID);
  return (title: string, intent: "success" | "error" | "info" | "warning" = "success") =>
    dispatchToast(
      <Toast>
        <ToastTitle>{title}</ToastTitle>
      </Toast>,
      { intent, timeout: intent === "error" ? 6000 : 3000 },
    );
}

/** Runs a server action, shows a toast, returns whether it succeeded. */
export function useRun() {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result<unknown>>, success?: string) =>
    new Promise<boolean>((resolve) => {
      start(async () => {
        try {
          const r = await fn();
          if (r.ok) {
            if (success) notify(success);
            resolve(true);
          } else {
            notify(r.error, "error");
            resolve(false);
          }
        } catch (e) {
          notify(e instanceof Error ? e.message : "Something went wrong. Try again.", "error");
          resolve(false);
        }
      });
    });
  return { run, pending };
}

// ---------------------------------------------------------------------------
// Form dialog
// ---------------------------------------------------------------------------
const useDialog = makeStyles({
  form: { display: "flex", flexDirection: "column", gap: "14px" },
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", "@media (max-width: 520px)": { gridTemplateColumns: "1fr" } },
});

export function FormGrid({ children }: { children: React.ReactNode }) {
  return <div className={useDialog().grid}>{children}</div>;
}

export function FormDialog({
  trigger,
  title,
  submitLabel,
  onSubmit,
  success,
  children,
  open: controlledOpen,
  onOpenChange,
  destructive,
}: {
  trigger?: React.ReactElement;
  title: string;
  submitLabel: string;
  onSubmit: (fd: FormData) => Promise<Result<unknown>>;
  success?: string;
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  destructive?: boolean;
}) {
  const s = useDialog();
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (o: boolean) => {
    setInnerOpen(o);
    onOpenChange?.(o);
  };
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const notify = useNotify();

  const surface = (
      <DialogSurface>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              try {
                const r = await onSubmit(fd);
                if (r.ok) {
                  setOpen(false);
                  setError(null);
                  if (success) notify(success);
                } else setError(r.error);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
              }
            });
          }}
        >
          <DialogBody>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent className={s.form}>
              {error && (
                <MessageBar intent="error">
                  <MessageBarBody>{error}</MessageBarBody>
                </MessageBar>
              )}
              {children}
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button appearance="secondary" type="button">
                  Cancel
                </Button>
              </DialogTrigger>
              <Button
                appearance="primary"
                type="submit"
                disabled={pending}
                icon={pending ? <Spinner size="tiny" /> : undefined}
                style={destructive ? { backgroundColor: tokens.colorPaletteRedBackground3 } : undefined}
              >
                {submitLabel}
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
  );
  const onOpen = (_: unknown, d: { open: boolean }) => {
    setOpen(d.open);
    if (!d.open) setError(null);
  };

  return trigger ? (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogTrigger disableButtonEnhancement>{trigger}</DialogTrigger>
      {surface}
    </Dialog>
  ) : (
    <Dialog open={open} onOpenChange={onOpen}>
      {surface}
    </Dialog>
  );
}

export function ConfirmDialog({
  trigger,
  title,
  body,
  confirmLabel,
  onConfirm,
  success,
}: {
  trigger: React.ReactElement;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<Result<unknown>>;
  success?: string;
}) {
  return (
    <FormDialog trigger={trigger} title={title} submitLabel={confirmLabel} onSubmit={() => onConfirm()} success={success} destructive>
      <Text>{body}</Text>
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------
export function AmountField({
  label = "Amount",
  name = "amount",
  currency,
  defaultValue,
  required = true,
  hint,
}: {
  label?: string;
  name?: string;
  currency?: string;
  defaultValue?: number | string | null;
  required?: boolean;
  hint?: string;
}) {
  return (
    <Field label={label} required={required} hint={hint}>
      <Input
        name={name}
        inputMode="decimal"
        autoComplete="off"
        defaultValue={defaultValue == null ? undefined : String(defaultValue)}
        contentAfter={currency ? <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>{currency === "MGA" ? "Ar" : currency}</Text> : undefined}
        required={required}
        className="num"
      />
    </Field>
  );
}

export function DateField({ label = "Date", name = "date", defaultValue, required = true }: { label?: string; name?: string; defaultValue?: string; required?: boolean }) {
  return (
    <Field label={label} required={required}>
      <Input type="date" name={name} defaultValue={defaultValue ?? (required ? todayISO() : undefined)} required={required} />
    </Field>
  );
}

export function PlatformSelect({
  platforms,
  name = "platformId",
  label = "Platform",
  defaultValue,
  required = true,
  onChange,
  allowNone,
  noneLabel = "—",
}: {
  platforms: Platform[];
  name?: string;
  label?: string;
  defaultValue?: string | null;
  required?: boolean;
  onChange?: (id: string) => void;
  allowNone?: boolean;
  noneLabel?: string;
}) {
  const active = platforms.filter((p) => !p.archived || p.id === defaultValue);
  return (
    <Field label={label} required={required}>
      <Select name={name} defaultValue={defaultValue ?? (allowNone ? "" : active[0]?.id)} onChange={(_, d) => onChange?.(d.value)} required={required}>
        {allowNone && <option value="">{noneLabel}</option>}
        {active.map((p) => (
          <option key={p.id} value={p.id} data-swatch={p.color ?? undefined}>
            {p.name} · {formatAmount(p.balance, p.currency)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function CategorySelect({
  categories,
  kind = "expense",
  name = "categoryId",
  label = "Category",
  defaultValue,
}: {
  categories: Category[];
  kind?: "expense" | "income";
  name?: string;
  label?: string;
  defaultValue?: string | null;
}) {
  const top = categories.filter((c) => c.kind === kind && !c.parentId);
  return (
    <Field label={label} style={{ minWidth: 0 }}>
      <Select name={name} defaultValue={defaultValue ?? ""} style={{ minWidth: 0 }}>
        <option value="">No category</option>
        {top.map((c) => {
          const subs = categories.filter((x) => x.parentId === c.id);
          return subs.length ? (
            <optgroup key={c.id} label={c.name}>
              <option value={c.id}>{c.name} (general)</option>
              {subs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

export function categoryLabel(categories: Category[], id: string | null) {
  if (!id) return null;
  const c = categories.find((x) => x.id === id);
  if (!c) return null;
  const parent = c.parentId ? categories.find((x) => x.id === c.parentId) : null;
  return parent ? `${parent.name} › ${c.name}` : c.name;
}

/** Root category id for grouping reports. */
export function rootCategoryId(categories: Category[], id: string | null) {
  if (!id) return null;
  const c = categories.find((x) => x.id === id);
  return c?.parentId ?? c?.id ?? null;
}
