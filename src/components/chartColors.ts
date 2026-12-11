"use client";

const COLORS = {
  brand: "#2460e8",
  brandSoft: "#c5d8fb",
  income: "#0f9d6b",
  spend: "#2460e8",
  over: "#d92d4a",
  warn: "#d0730c",
  grid: "#e3e9f4",
  axis: "#5b6782",
  limit: "#14213d",
  series: ["#2460e8", "#14b8c4", "#8b5cf6", "#f08c2e", "#e5487a", "#0f9d6b", "#c49a12", "#5b6782", "#4f46e5", "#0ea5e9"],
};

// Recharts writes colours as SVG attributes, which can't read CSS variables.
export function useChartColors() {
  return COLORS;
}
