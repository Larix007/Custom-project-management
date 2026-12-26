import { describe, expect, it } from 'vitest';
import { inkOn } from '../../../src/ui/kit/ink';

/** WCAG contrast of two "#rrggbb" colours. */
function contrast(a: string, b: string): number {
  const light = (hex: string): number => {
    const [r, g, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!;
  };
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

describe('text on a colour chosen as data (R-PLN-45: Smx_Style writes the stage bands with TextColorOn)', () => {
  it('reads on the colours of the seeded stages, the light ones included', () => {
    for (const color of ['#22a7d6', '#f2c500', '#1f2a44', '#2f5597', '#fff2cc']) expect(contrast(color, inkOn(color)!)).toBeGreaterThan(4);
  });
  it('leaves the ink of the theme on a colour of the theme', () => {
    expect(inkOn('var(--red-tint)')).toBeUndefined();
  });
});
