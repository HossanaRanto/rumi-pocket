"use client";

import { Input, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { Checkmark16Filled } from "@fluentui/react-icons";
import { useId, useRef, useState } from "react";

/**
 * Colours to choose from, by hue. Includes every colour the app used before,
 * so existing platforms and categories show as selected.
 */
export const PALETTE: { hex: string; name: string }[] = [
  { hex: "#2460e8", name: "Royal blue" },
  { hex: "#0f6cbd", name: "Blue" },
  { hex: "#0ea5e9", name: "Sky" },
  { hex: "#14b8c4", name: "Cyan" },
  { hex: "#038387", name: "Teal" },
  { hex: "#0f9d6b", name: "Emerald" },
  { hex: "#107c10", name: "Green" },
  { hex: "#65a30d", name: "Lime" },
  { hex: "#986f0b", name: "Gold" },
  { hex: "#eab308", name: "Yellow" },
  { hex: "#f59e0b", name: "Amber" },
  { hex: "#ca5010", name: "Orange" },
  { hex: "#ea580c", name: "Tangerine" },
  { hex: "#d92d4a", name: "Rose red" },
  { hex: "#c50f1f", name: "Red" },
  { hex: "#e11d74", name: "Pink" },
  { hex: "#c026d3", name: "Magenta" },
  { hex: "#8b5cf6", name: "Violet" },
  { hex: "#8764b8", name: "Purple" },
  { hex: "#6d28d9", name: "Indigo" },
  { hex: "#78716c", name: "Stone" },
  { hex: "#616161", name: "Grey" },
  { hex: "#475569", name: "Slate" },
  { hex: "#1f2937", name: "Ink" },
];

const HEX = /^#[0-9a-f]{6}$/i;

const useStyles = makeStyles({
  root: { display: "grid", gap: "10px" },
  grid: { display: "flex", flexWrap: "wrap", gap: "6px" },
  swatch: {
    position: "relative",
    width: "32px",
    height: "32px",
    borderRadius: "50%",
    border: "none",
    padding: 0,
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
    color: "#fff",
    boxShadow: "inset 0 0 0 1px rgba(15, 23, 42, 0.12)",
    transition: "scale 140ms ease, box-shadow 140ms ease",
    ":hover": { scale: "1.1" },
    ":focus-visible": { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "2px" },
    "@media (prefers-reduced-motion: reduce)": { transition: "none", ":hover": { scale: "1" } },
  },
  selected: {
    boxShadow: "0 0 0 2px #fff, 0 0 0 4px var(--rp-swatch-ring)",
  },
  custom: {
    backgroundImage: "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #14b8c4, #2460e8, #8b5cf6, #e11d74, #ef4444)",
  },
  nativeInput: {
    position: "absolute",
    inset: 0,
    opacity: 0,
    width: "100%",
    height: "100%",
    cursor: "pointer",
    border: "none",
    padding: 0,
  },
  row: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" },
  preview: {
    width: "36px",
    height: "36px",
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: "inset 0 0 0 1px rgba(15, 23, 42, 0.12)",
    flexShrink: 0,
  },
  hex: { width: "130px" },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** Light colours get a dark check mark so it stays visible. */
function checkColor(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? "#1f2937" : "#ffffff";
}

/**
 * Pick a colour from the palette, the system colour picker, or a hex code.
 * Submits the value as a hidden input called `name`.
 */
export function ColorPicker({
  name = "color",
  label = "Colour",
  defaultValue,
  onChange,
}: {
  name?: string;
  label?: string;
  defaultValue?: string | null;
  onChange?: (hex: string) => void;
}) {
  const s = useStyles();
  const labelId = useId();
  const start = defaultValue && HEX.test(defaultValue) ? defaultValue.toLowerCase() : PALETTE[0].hex;
  const [value, setValue] = useState(start);
  const [text, setText] = useState(start);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const set = (hex: string) => {
    const v = hex.toLowerCase();
    setValue(v);
    setText(v);
    onChange?.(v);
  };
  const inPalette = PALETTE.findIndex((p) => p.hex === value);
  const focusIndex = inPalette >= 0 ? inPalette : 0;

  // Arrow keys move through the palette, like a radio group.
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? PALETTE.length - 1 : (i + delta + PALETTE.length) % PALETTE.length;
    set(PALETTE[next].hex);
    refs.current[next]?.focus();
  };

  const named = PALETTE.find((p) => p.hex === value)?.name;

  return (
    <div className={s.root}>
      <Text id={labelId} weight="semibold" size={300}>
        {label}
      </Text>
      <input type="hidden" name={name} value={value} />
      <div className={s.grid} role="radiogroup" aria-labelledby={labelId}>
        {PALETTE.map((p, i) => {
          const on = p.hex === value;
          return (
            <button
              key={p.hex}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={p.name}
              title={p.name}
              tabIndex={i === focusIndex ? 0 : -1}
              className={mergeClasses(s.swatch, on && s.selected)}
              style={{ backgroundColor: p.hex, ["--rp-swatch-ring" as string]: p.hex }}
              onClick={() => set(p.hex)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              {on && <Checkmark16Filled style={{ color: checkColor(p.hex) }} />}
            </button>
          );
        })}
      </div>
      <div className={s.row}>
        <span className={s.preview} style={{ backgroundColor: value }} aria-hidden />
        <span className={mergeClasses(s.swatch, s.custom, inPalette < 0 && s.selected)} style={{ ["--rp-swatch-ring" as string]: value }} title="Any colour">
          <input
            type="color"
            className={s.nativeInput}
            value={value}
            onChange={(e) => set(e.target.value)}
            aria-label="Choose any colour"
          />
        </span>
        <Input
          className={s.hex}
          aria-label="Hex colour code"
          value={text}
          maxLength={7}
          onChange={(_, d) => {
            const t = d.value.startsWith("#") ? d.value : `#${d.value}`;
            setText(t);
            if (HEX.test(t)) set(t);
          }}
          onBlur={() => setText(value)}
        />
        <Text size={200} className={s.muted}>
          {named ?? "Custom colour"}
        </Text>
      </div>
    </div>
  );
}
