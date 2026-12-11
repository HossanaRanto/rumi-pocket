"use client";

import { makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { BrandMark } from "./Brand";

const useStyles = makeStyles({
  page: {
    minHeight: "100dvh",
    display: "grid",
    placeItems: "center",
    padding: "24px 16px",
  },
  panel: {
    width: "100%",
    maxWidth: "400px",
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    padding: "36px 32px",
    borderRadius: "28px",
    "@media (max-width: 480px)": { padding: "28px 22px" },
  },
  brand: { display: "flex", alignItems: "center", gap: "10px" },
  heading: { display: "flex", flexDirection: "column", gap: "4px" },
  foot: { color: tokens.colorNeutralForeground3, textAlign: "center" },
});

export function AuthFrame({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const s = useStyles();
  return (
    <main className={s.page}>
      <div className={mergeClasses("rp-glass rp-rise", s.panel)}>
        <div className={s.brand}>
          <BrandMark />
          <Text weight="semibold" size={400}>
            Rumi Pocket
          </Text>
        </div>
        <div className={s.heading}>
          <Text as="h1" size={600} weight="semibold" style={{ margin: 0 }}>
            {title}
          </Text>
          {subtitle && <Text style={{ color: tokens.colorNeutralForeground2 }}>{subtitle}</Text>}
        </div>
        {children}
        {footer && (
          <Text size={300} className={s.foot}>
            {footer}
          </Text>
        )}
      </div>
    </main>
  );
}

export const useFormStyles = makeStyles({
  form: { display: "flex", flexDirection: "column", gap: "16px" },
  row: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" },
  submit: { width: "100%" },
});
