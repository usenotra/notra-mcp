export type Theme = "light" | "dark";

type Swatch = { light: string; dark: string };

export const PRIMARY: Swatch = { light: "#8B5CF6", dark: "#9C87E3" };
export const SECONDARY: Swatch = { light: "#18929F", dark: "#20ABBA" };
export const REFERRAL: Swatch = { light: "#E89A1C", dark: "#FFB547" };
export const MUTED: Swatch = { light: "#8A8A94", dark: "#9A9AA4" };

const BLUE: Swatch = { light: "#358FF3", dark: "#5AA6F6" };
const GREEN: Swatch = { light: "#1FA85B", dark: "#3ED187" };
const PINK: Swatch = { light: "#DB3FA3", dark: "#F062BE" };
const RED: Swatch = { light: "#DC4343", dark: "#F06A6A" };
const GOLD: Swatch = { light: "#B68F3C", dark: "#DAB15E" };
const GRAY: Swatch = { light: "#6B6B75", dark: "#9A9AA4" };

const SERIES: Swatch[] = [PRIMARY, SECONDARY, REFERRAL, BLUE, GREEN, PINK, RED, GOLD, GRAY];

const EXTRA: Swatch[] = [
  { light: "#5B5BD6", dark: "#8B8BF0" },
  { light: "#0E9FB8", dark: "#3CC4DB" },
  { light: "#E2622B", dark: "#F2864F" },
  { light: "#7A8B2E", dark: "#A6B84F" },
  { light: "#C2416B", dark: "#E36A93" },
];

/** Fixed colours per answer engine, so an engine looks the same in every view. Violet stays reserved for totals. */
const ENGINE_SWATCHES: Record<string, Swatch> = {
  ChatGPT: GREEN,
  Claude: REFERRAL,
  Gemini: BLUE,
  Google: RED,
  Perplexity: SECONDARY,
  Copilot: PINK,
  Meta: GOLD,
  Grok: GRAY,
};

export const SENTIMENT = {
  positive: { light: "#2F855A", dark: "#4CB07D" },
  neutral: { light: "#D4D4D8", dark: "#52525B" },
  negative: { light: "#D8402F", dark: "#EF7566" },
};

/** Score bands shared by the readiness gauge and score chips. */
const SCORE = {
  good: { light: "#2F855A", dark: "#4CB07D" },
  fair: { light: "#D98A0B", dark: "#F5B546" },
  poor: { light: "#D8402F", dark: "#EF7566" },
};

export function scoreColor(score: number, theme: Theme): string {
  return (score >= 80 ? SCORE.good : score >= 50 ? SCORE.fair : SCORE.poor)[theme];
}

export function pick(swatch: Swatch, theme: Theme): string {
  return swatch[theme];
}

export function seriesColor(index: number, theme: Theme): string {
  return SERIES[index % SERIES.length][theme];
}

/** Colour for an engine family label from `engineFamily`. */
export function engineColor(family: string, theme: Theme): string {
  const fixed = ENGINE_SWATCHES[family];
  if (fixed) return fixed[theme];
  let hash = 0;
  for (const char of family) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return EXTRA[hash % EXTRA.length][theme];
}
