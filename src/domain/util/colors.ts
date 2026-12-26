// Colours written in text, and the ink that reads on them. Pure.

export interface Rgb { r: number; g: number; b: number }

/** C-PLN-38: "#RRGGBB" (the "#" may be left out); null when it does not read. */
export function hexToRgb(text: unknown): Rgb | null {
  if (typeof text !== 'string') return null;
  const hex = text.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
}

export const rgbText = (color: Rgb): string => `#${[color.r, color.g, color.b].map((part) => part.toString(16).padStart(2, '0')).join('')}`;

/** R-PLN-45: white text on a dark fill (299 R + 587 G + 114 B under 128000), the dark text otherwise. */
export function textColorOn(fill: string, darkText: string): string {
  const color = hexToRgb(fill);
  if (!color) return darkText;
  return color.r * 299 + color.g * 587 + color.b * 114 < 128000 ? '#ffffff' : darkText;
}
