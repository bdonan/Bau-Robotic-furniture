// units.js — how lengths and weights read to the client (feet and inches, pounds). Pure (no DOM), so it runs in Node too.
// Everything inside the app stays in millimetres and kilograms; only the client-facing text
// converts. The studio section and the robot program are always metric.

export const UNITS = 'us'; // 'us' = feet, inches and pounds · 'metric' = millimetres and kilograms

const MM_PER_IN = 25.4, LB_PER_KG = 2.20462;
const EIGHTHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
const SPOKEN = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];
const num = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

/** Millimetres as inches to the nearest eighth: 450 -> "17¾", 12.7 -> "½", -38.1 -> "−1½". */
export function inches(mm) {
  const e = Math.round((Math.abs(mm) / MM_PER_IN) * 8), w = Math.floor(e / 8), f = e % 8;
  return (mm < 0 && e ? '−' : '') + (w || !f ? num(w) : '') + EIGHTHS[f];
}

/** Millimetres as feet and inches, to the nearest eighth: 450 -> "1′ 5¾″", 1219.2 -> "4′", 280 -> "11″". */
export function feetInches(mm) {
  const e = Math.round((Math.abs(mm) / MM_PER_IN) * 8), ft = Math.floor(e / 96), r = e % 96, w = Math.floor(r / 8), f = r % 8;
  const inch = (w || !f ? String(w) : '') + EIGHTHS[f] + '″';
  return (mm < 0 && e ? '−' : '') + (ft ? (r ? `${ft}′ ${inch}` : `${ft}′`) : inch);
}

/** One length for the client: "1′ 5¾″" or "450 mm". */
export const len = (mm) => (UNITS === 'us' ? feetInches(mm) : `${num(mm)} mm`);

/** The same length for a screen reader: "1 foot 5 and 3/4 inches". */
export function lenSpoken(mm) {
  if (UNITS !== 'us') return `${num(mm)} millimetres`;
  const e = Math.round((Math.abs(mm) / MM_PER_IN) * 8), ft = Math.floor(e / 96), r = e % 96, w = Math.floor(r / 8), f = r % 8;
  const parts = [];
  if (ft) parts.push(`${ft} ${ft === 1 ? 'foot' : 'feet'}`);
  if (r || !ft) parts.push(`${w && f ? `${w} and ${SPOKEN[f]}` : w ? w : f ? SPOKEN[f] : 0} ${w === 1 && !f ? 'inch' : 'inches'}`);
  return (mm < 0 && e ? 'minus ' : '') + parts.join(' ');
}

/** Width × depth × height: "1′ 2¾″ × 1′ 2¾″ × 1′ 5¾″". */
export const size3 = (a, b, c) => (UNITS === 'us' ? [a, b, c].map(feetInches).join(' × ') : `${num(a)} × ${num(b)} × ${num(c)} mm`);

/** Weight: "17.4 lb" or "7.9 kg". */
export const weight = (kg) => (UNITS === 'us' ? `${num(kg * LB_PER_KG, 1)} lb` : `${num(kg, 1)} kg`);

/**
 * How a millimetre slider runs for the client. In US units it moves in quarter inches
 * (eighths for fine sliders) inside the model's own millimetre range; `f` converts back to mm.
 */
export function sliderScale(min, max, step) {
  if (UNITS !== 'us') return { f: 1, min, max, step };
  const st = step >= 2 ? 0.25 : 0.125;
  return { f: MM_PER_IN, step: st, min: Math.ceil(min / MM_PER_IN / st) * st, max: Math.floor(max / MM_PER_IN / st) * st };
}
