"use client";

import { Button, makeStyles, Text, Tooltip } from "@fluentui/react-components";
import { ChevronLeft20Regular, ChevronRight20Regular } from "@fluentui/react-icons";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addMonths, formatMonth } from "@/lib/dates";

const useStyles = makeStyles({
  root: { display: "inline-flex", alignItems: "center", gap: "4px" },
  label: { minWidth: "130px", textAlign: "center" },
});

/** Prev / next month control that writes ?month=YYYY-MM. */
export function MonthPicker({ month, param = "month" }: { month: string; param?: string }) {
  const s = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const go = (n: number) => {
    const next = new URLSearchParams(sp.toString());
    next.set(param, addMonths(month, n).slice(0, 7));
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <div className={s.root}>
      <Tooltip content="Previous month" relationship="label">
        <Button appearance="subtle" icon={<ChevronLeft20Regular />} onClick={() => go(-1)} />
      </Tooltip>
      <Text weight="semibold" className={s.label}>
        {formatMonth(month)}
      </Text>
      <Tooltip content="Next month" relationship="label">
        <Button appearance="subtle" icon={<ChevronRight20Regular />} onClick={() => go(1)} />
      </Tooltip>
    </div>
  );
}
