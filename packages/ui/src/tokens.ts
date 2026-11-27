export const TABLETAP_TOKENS = {
  colors: {
    bg: '#faf7f2',
    surface: '#ffffff',
    surfaceMuted: '#f2ece3',
    ink: '#1f1a17',
    inkMuted: '#5c5149',
    border: '#e5ddd1',
    accentDefault: '#9a3412',
    accentInk: '#ffffff',
    kitchenBg: '#111315',
    kitchenSurface: '#1b1f24',
  },
  radii: {
    card: '16px',
    pill: '9999px',
  },
  touchTargetMinPx: 44,
  motionMs: 200,
} as const;

function srgbChannelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, got: ${hex}`);
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors.
 * AA normal text requires >= 4.5, AA large text / UI >= 3.0.
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
