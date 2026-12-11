"use client";

import { Field, Input, makeStyles, Text, tokens } from "@fluentui/react-components";
import { ArrowDown20Regular } from "@fluentui/react-icons";
import { useState } from "react";
import { createTransfer } from "@/app/actions/pocket";
import { AmountField, DateField, FormDialog, FormGrid, PlatformSelect } from "@/components/ui";
import { decimalsFor, formatAmount, parseAmount } from "@/lib/money";
import type { Platform } from "@/lib/types";

const useStyles = makeStyles({
  arrow: { display: "flex", justifyContent: "center", color: tokens.colorNeutralForeground3 },
  rate: { color: tokens.colorNeutralForeground2 },
});

export function TransferDialog({
  pocketId,
  platforms,
  trigger,
  title = "Transfer money",
  defaults,
}: {
  pocketId: string;
  platforms: Platform[];
  trigger: React.ReactElement;
  title?: string;
  defaults?: { fromId?: string; toId?: string; amount?: number; note?: string };
}) {
  const s = useStyles();
  const active = platforms.filter((p) => !p.archived);
  const [fromId, setFromId] = useState(defaults?.fromId ?? active[0]?.id ?? "");
  const [toId, setToId] = useState(defaults?.toId ?? active[1]?.id ?? active[0]?.id ?? "");
  const [fromAmount, setFromAmount] = useState(defaults?.amount ? String(defaults.amount) : "");
  const [toAmount, setToAmount] = useState("");
  const [rate, setRate] = useState("");
  const from = platforms.find((p) => p.id === fromId);
  const to = platforms.find((p) => p.id === toId);
  const same = from && to && from.currency === to.currency;

  const recompute = (amountStr: string, rateStr: string) => {
    const a = parseAmount(amountStr);
    const r = Number(rateStr.replace(",", "."));
    if (a && r > 0 && to) setToAmount(String(Number((a * r).toFixed(decimalsFor(to.currency)))));
  };

  return (
    <FormDialog trigger={trigger} title={title} submitLabel="Transfer" success="Transfer saved" onSubmit={(fd) => createTransfer(pocketId, fd)}>
      <PlatformSelect platforms={platforms} name="fromId" label="From" defaultValue={fromId} onChange={setFromId} />
      <Field label="Amount sent" required hint={from ? `Available: ${formatAmount(from.balance, from.currency)}` : undefined}>
        <Input
          name="fromAmount"
          inputMode="decimal"
          className="num"
          autoComplete="off"
          value={fromAmount}
          onChange={(_, d) => {
            setFromAmount(d.value);
            if (!same) recompute(d.value, rate);
          }}
          contentAfter={<Text size={200}>{from?.currency === "MGA" ? "Ar" : from?.currency}</Text>}
        />
      </Field>
      <div className={s.arrow} aria-hidden>
        <ArrowDown20Regular />
      </div>
      <PlatformSelect platforms={platforms} name="toId" label="To" defaultValue={toId} onChange={setToId} />
      {!same && from && to && (
        <Field label={`Rate: 1 ${from.currency} = ? ${to.currency}`} hint="The rate you actually got. Change either this or the amount received.">
          <Input
            inputMode="decimal"
            value={rate}
            onChange={(_, d) => {
              setRate(d.value);
              recompute(fromAmount, d.value);
            }}
          />
        </Field>
      )}
      <FormGrid>
        <Field label="Amount received" required>
          <Input
            name="toAmount"
            inputMode="decimal"
            className="num"
            value={same ? fromAmount : toAmount}
            readOnly={!!same}
            onChange={(_, d) => {
              setToAmount(d.value);
              const a = parseAmount(fromAmount);
              const b = parseAmount(d.value);
              if (a && b) setRate(String(Number((b / a).toPrecision(8))));
            }}
            contentAfter={<Text size={200}>{to?.currency === "MGA" ? "Ar" : to?.currency}</Text>}
          />
        </Field>
        <AmountField name="fee" label="Fee" currency={from?.currency} required={false} hint="Taken from the sending platform." />
      </FormGrid>
      <DateField />
      <Field label="Note">
        <Input name="note" placeholder="Optional" defaultValue={defaults?.note} />
      </Field>
    </FormDialog>
  );
}
