import { createLightTheme, type BrandVariants, type Theme } from "@fluentui/react-components";

// A clear, trustworthy blue: the ramp Fluent uses for buttons, links, focus and selection.
const brand: BrandVariants = {
  10: "#020817",
  20: "#091a42",
  30: "#0c2563",
  40: "#0e307f",
  50: "#113c9b",
  60: "#1447b7",
  70: "#1a53d2",
  80: "#2460e8",
  90: "#3d73ee",
  100: "#5787f1",
  110: "#729bf4",
  120: "#8eb0f7",
  130: "#a9c4f9",
  140: "#c5d8fb",
  150: "#e0ebfd",
  160: "#f1f6fe",
};

const base = createLightTheme(brand);

export const rumiTheme: Theme = {
  ...base,
  fontFamilyBase: `var(--font-rumi), "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif`,
  fontFamilyNumeric: `var(--font-rumi), "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`,
  // Softer, rounder shapes everywhere.
  borderRadiusSmall: "6px",
  borderRadiusMedium: "10px",
  borderRadiusLarge: "16px",
  borderRadiusXLarge: "24px",
  colorNeutralForeground1: "#14213d",
  colorNeutralForeground2: "#2d3a55",
  colorNeutralForeground3: "#5b6782",
  colorNeutralForeground4: "#7a859c",
  colorNeutralStroke1: "#cdd6e6",
  colorNeutralStroke2: "#dfe5f0",
  colorNeutralStroke3: "#eaeef6",
  colorNeutralBackground2: "transparent",
  colorNeutralBackground3: "#eef2f9",
  colorNeutralBackground4: "#e8edf6",
  colorNeutralBackground5: "#e3e9f4",
};
