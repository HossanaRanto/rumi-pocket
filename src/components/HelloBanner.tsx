"use client";

import { makeStyles, Text, tokens } from "@fluentui/react-components";

const W = 900;
const H = 220;
const LINES = 34;

// A fan of fine sine lines, computed once so server and client render the same SVG.
const PATHS = Array.from({ length: LINES }, (_, i) => {
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 15) {
    const t = x / W;
    const spread = 0.25 + t * 1.1;
    const y = 150 - t * 70 + Math.sin(t * Math.PI * 1.7 + i * 0.09) * 46 * spread + (i - LINES / 2) * 2.4 * spread;
    pts.push(`${x},${y.toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
});

const useStyles = makeStyles({
  banner: {
    position: "relative",
    overflow: "hidden",
    minHeight: "150px",
    padding: "28px 28px 26px",
    marginTop: "8px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "6px",
    "@media (max-width: 520px)": { padding: "22px 20px 40px", minHeight: "130px" },
  },
  waves: {
    position: "absolute",
    top: 0,
    right: 0,
    height: "100%",
    width: "min(75%, 900px)",
    pointerEvents: "none",
    maskImage: "linear-gradient(90deg, transparent 0%, #000 35%)",
    WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 35%)",
    "@media (max-width: 680px)": {
      width: "100%",
      height: "60%",
      top: "auto",
      bottom: 0,
      opacity: 0.55,
      maskImage: "linear-gradient(90deg, transparent 0%, #000 60%)",
      WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 60%)",
    },
  },
  hello: {
    position: "relative",
    margin: 0,
    fontSize: "clamp(26px, 4vw, 36px)",
    lineHeight: 1.15,
    fontWeight: 700,
    letterSpacing: "-0.025em",
    color: tokens.colorNeutralForeground1,
  },
  name: {
    backgroundImage: "linear-gradient(90deg, #0e8fa3 0%, #2460e8 60%, #6d4fe0 100%)",
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    color: "transparent",
  },
  sub: { position: "relative", color: tokens.colorNeutralForeground3, fontSize: "16px" },
});

export function HelloBanner({ name, subtitle }: { name: string; subtitle: string }) {
  const s = useStyles();
  return (
    <section className={`rp-glass rp-rise rp-hello ${s.banner}`}>
      <svg className={s.waves} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="rp-wave" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#14b8c4" />
            <stop offset="0.55" stopColor="#2460e8" />
            <stop offset="1" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <g className="rp-waves">
          {PATHS.map((d, i) => (
            <path
              key={i}
              d={d}
              pathLength={1}
              fill="none"
              stroke="url(#rp-wave)"
              strokeWidth={0.9}
              strokeOpacity={0.25 + (i / LINES) * 0.45}
              vectorEffect="non-scaling-stroke"
              style={{ animationDelay: `${i * 22}ms` }}
            />
          ))}
        </g>
      </svg>
      <Text as="h1" className={s.hello}>
        Hello, <span className={s.name}>{name}</span>
      </Text>
      <Text className={s.sub}>{subtitle}</Text>
    </section>
  );
}
