// The company has one colour and each business has its own. Text on them always stays readable.
const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const SWATCHES = ['#006a4e', '#1f4e8c', '#5b3a8e', '#a3225c', '#b0431a', '#7a5a00', '#0f6673', '#2c3a47'];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number) { const y = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function light(h: string) { const c = rgb(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
export function contrast(a: string, b: string) { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** Moves a colour toward ink or white until it reads on the page. */
export function readable(hex: string, ratio: number, dark: boolean) {
  const page = dark ? '#262c2b' : '#ffffff', to = dark ? '#ffffff' : '#15211d';
  let out = hex;
  for (let t = 0; t <= 1 && contrast(out, page) < ratio; t += 0.05) out = mix(hex, to, t);
  return out;
}
/** Background and text that go together. */
export function pair(hex: string): [string, string] {
  if (contrast('#ffffff', hex) >= 4.5) return [hex, '#ffffff'];
  if (contrast('#15211d', hex) >= 4.5) return [hex, '#15211d'];
  let bg = hex;
  for (let t = 0; t < 1 && contrast('#ffffff', bg) < 4.5; t += 0.02) bg = mix(hex, '#000000', t);
  return [bg, '#ffffff'];
}
export const paint = (hex: string) => { const [background, color] = pair(hex); return { background, color }; };
export function businessColour(b: { id: number; color: string | null; head_office: boolean } | undefined, accent: string) {
  if (!b) return accent;
  return b.color || (b.head_office ? accent : HUES[(b.id - 1) % HUES.length]);
}
/** Steps of one colour, for parts that have an order but no identity of their own. */
export const shade = (i: number, base: string, dark: boolean) => mix(base, dark ? '#1c2120' : '#ffffff', [0, 0.32, 0.54, 0.68, 0.78][Math.min(i, 4)] * (dark ? 0.8 : 1));
