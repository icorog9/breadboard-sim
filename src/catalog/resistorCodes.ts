export interface ResistorBandColor {
  name: string;
  hex: string;
}

const DIGIT_COLORS: ResistorBandColor[] = [
  { name: 'Black', hex: '#1F242B' },
  { name: 'Brown', hex: '#7B4B2A' },
  { name: 'Red', hex: '#DC2626' },
  { name: 'Orange', hex: '#EA580C' },
  { name: 'Yellow', hex: '#EAB308' },
  { name: 'Green', hex: '#16A34A' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Violet', hex: '#7C3AED' },
  { name: 'Gray', hex: '#6B7280' },
  { name: 'White', hex: '#F3F4F6' },
];

const MULTIPLIER_COLORS: Record<number, ResistorBandColor> = {
  [-2]: { name: 'Silver', hex: '#9CA3AF' },
  [-1]: { name: 'Gold', hex: '#CA8A04' },
  0: DIGIT_COLORS[0],
  1: DIGIT_COLORS[1],
  2: DIGIT_COLORS[2],
  3: DIGIT_COLORS[3],
  4: DIGIT_COLORS[4],
  5: DIGIT_COLORS[5],
  6: DIGIT_COLORS[6],
  7: DIGIT_COLORS[7],
  8: DIGIT_COLORS[8],
  9: DIGIT_COLORS[9],
};

function getToleranceColor(tolerancePct: number): ResistorBandColor {
  if (tolerancePct <= 1) return { name: 'Brown (1%)', hex: '#7B4B2A' };
  if (tolerancePct <= 2) return { name: 'Red (2%)', hex: '#DC2626' };
  if (tolerancePct <= 5) return { name: 'Gold (5%)', hex: '#CA8A04' };
  return { name: 'Silver (10%)', hex: '#9CA3AF' };
}

/**
 * Computes exact 4-band or 5-band resistor color stripes for 1Ω ~ 100MΩ.
 */
export function getResistorColorBands(
  ohms: number,
  bands: 4 | 5 = 4,
  tolerancePct = 5,
): ResistorBandColor[] {
  const clamped = Math.max(1, Math.min(1e8, ohms));
  const tolColor = getToleranceColor(tolerancePct);

  if (bands === 5) {
    const exp = Math.floor(Math.log10(clamped)) - 2;
    const sig = Math.round(clamped / Math.pow(10, exp));
    const clampedSig = Math.max(100, Math.min(999, sig));
    const d1 = Math.floor(clampedSig / 100);
    const d2 = Math.floor((clampedSig % 100) / 10);
    const d3 = clampedSig % 10;
    const mult = MULTIPLIER_COLORS[Math.max(-2, Math.min(9, exp))] ?? DIGIT_COLORS[0];
    return [DIGIT_COLORS[d1], DIGIT_COLORS[d2], DIGIT_COLORS[d3], mult, tolColor];
  }

  // 4-band standard
  const exp = Math.floor(Math.log10(clamped)) - 1;
  const sig = Math.round(clamped / Math.pow(10, exp));
  const clampedSig = Math.max(10, Math.min(99, sig));
  const d1 = Math.floor(clampedSig / 10);
  const d2 = clampedSig % 10;
  const mult = MULTIPLIER_COLORS[Math.max(-2, Math.min(9, exp))] ?? DIGIT_COLORS[0];
  return [DIGIT_COLORS[d1], DIGIT_COLORS[d2], mult, tolColor];
}

export function formatResistance(ohms: number): string {
  if (ohms >= 1e6) {
    const v = ohms / 1e6;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}MΩ`;
  }
  if (ohms >= 1e3) {
    const v = ohms / 1e3;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}kΩ`;
  }
  return `${ohms}Ω`;
}

export function formatCapacitance(uF: number): string {
  if (uF < 0.001) {
    return `${Math.round(uF * 1e6)}pF`;
  }
  if (uF < 1) {
    const nF = uF * 1000;
    return `${Number.isInteger(nF) ? nF : nF.toFixed(1)}nF`;
  }
  return `${Number.isInteger(uF) ? uF : uF.toFixed(2)}µF`;
}
