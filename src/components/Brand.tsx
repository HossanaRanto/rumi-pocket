import { tokens } from "@fluentui/react-components";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill={tokens.colorBrandBackground} />
      <path d="M8 10.5h16v9.5a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4z" fill="#fff" />
      <path d="M8 10.5c0-1.7 1.3-3 3-3h10c1.7 0 3 1.3 3 3" fill="none" stroke="#fff" strokeWidth="2" />
      <circle cx="16" cy="16.5" r="2.2" fill={tokens.colorBrandBackground} />
    </svg>
  );
}
