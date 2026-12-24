// Saving the WBS diagram as a picture: the colours of the theme shown are
// read from the page, and the SVG the domain writes is drawn on a canvas to
// give a PNG. Everything stays in the browser: nothing is sent anywhere.
import { SVG_THEME, type SvgTheme } from '../../../domain/outline/diagram';

/** The colours of the theme the user reads the diagram in; those of the light theme when the page cannot say. */
export function themeOf(element: Element | null): SvgTheme {
  if (!element) return SVG_THEME;
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string): string => style.getPropertyValue(name).trim() || fallback;
  return {
    ink: read('--ink', SVG_THEME.ink), muted: read('--muted', SVG_THEME.muted), surface: read('--surface', SVG_THEME.surface),
    line: read('--border-strong', SVG_THEME.line), accent: read('--accent', SVG_THEME.accent), track: read('--fill', SVG_THEME.track),
    late: read('--orange', SVG_THEME.late), font: SVG_THEME.font,
  };
}

const MAX_SIDE = 8000;

/** Draws an SVG document as a PNG, twice as dense as the screen unless the picture would be too large. Null when the browser cannot. */
export function exportPng(svg: string, width: number, height: number): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const scale = Math.min(2, MAX_SIDE / Math.max(width, height, 1));
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const done = (bytes: Uint8Array | null): void => {
      URL.revokeObjectURL(url);
      resolve(bytes);
    };
    image.onerror = () => done(null);
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) return done(null);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return done(null);
        void blob.arrayBuffer().then((buffer) => done(new Uint8Array(buffer)), () => done(null));
      }, 'image/png');
    };
    image.src = url;
  });
}
