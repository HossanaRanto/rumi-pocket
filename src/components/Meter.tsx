"use client";

import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  track: {
    position: "relative",
    height: "8px",
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground5,
    overflow: "hidden",
  },
  thin: { height: "6px" },
  fill: { position: "absolute", inset: "0 auto 0 0", borderRadius: tokens.borderRadiusCircular, transition: "width 200ms ease-out" },
  ok: { backgroundImage: "linear-gradient(90deg, #2460e8, #8b5cf6)" },
  warn: { backgroundColor: tokens.colorPaletteMarigoldBackground3 },
  over: { backgroundColor: tokens.colorPaletteRedBackground3 },
  done: { backgroundImage: "linear-gradient(90deg, #0f9d6b, #14b8c4)" },
});

/**
 * Used vs planned. The bar fills to 100% of plan; status is also given in text
 * by the caller, so colour is never the only signal.
 */
/** `goal`: a target to reach (savings), so a full bar is good news, never a warning. */
export function Meter({ used, limit, thin, label, goal }: { used: number; limit: number; thin?: boolean; label: string; goal?: boolean }) {
  const s = useStyles();
  const ratio = limit > 0 ? used / limit : used > 0 ? 2 : 0;
  const tone = goal ? (ratio >= 1 ? s.done : s.ok) : ratio > 1 ? s.over : ratio >= 0.8 ? s.warn : s.ok;
  return (
    <div
      className={mergeClasses(s.track, thin && s.thin)}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(limit, 0)}
      aria-valuenow={Math.max(used, 0)}
    >
      <div className={mergeClasses("rp-grow", s.fill, tone)} style={{ width: `${Math.min(Math.max(ratio, 0), 1) * 100}%` }} />
    </div>
  );
}

export function meterStatus(used: number, limit: number) {
  if (limit <= 0) return used > 0 ? "over" : "ok";
  const r = used / limit;
  return r > 1 ? "over" : r >= 0.8 ? "warn" : "ok";
}
