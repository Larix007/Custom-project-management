// Builds dist/jalons.html: ONE self-contained file (JS and CSS inlined), no
// external request, usable from file:// (architecture § 1, § 2).
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = resolve(root, 'dist/jalons.html');
const dev = process.argv.includes('--dev');
const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));

const result = await build({
  absWorkingDir: root,
  entryPoints: { app: 'src/main.tsx' },
  bundle: true,
  write: false,
  outdir: 'dist',
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'none',
  charset: 'utf8',
  // Fonts and images referenced from CSS or TSX are inlined: nothing is fetched.
  loader: { '.svg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl' },
  define: {
    'process.env.NODE_ENV': dev ? '"development"' : '"production"',
    // The version and the date of the build are embedded: the "About" box and the new-version notice read them.
    __JALONS_VERSION__: JSON.stringify(manifest.version ?? '0.0.0'),
    __JALONS_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  logLevel: 'warning',
});

let js = '';
let css = '';
for (const file of result.outputFiles) {
  if (file.path.endsWith('.js')) js += file.text;
  else if (file.path.endsWith('.css')) css += file.text;
}
if (!js) throw new Error('build: no JavaScript output');

// An inline <script> ends at the first "</script"; an inline <style> at "</style".
const safeJs = js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const safeCss = css.replace(/<\/(style)/gi, '<\\/$1');

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">
<title>Jalons</title>
<style>${safeCss}</style>
</head>
<body>
<div id="app"></div>
<script>${safeJs}</script>
</body>
</html>
`;

const external = html.match(/(?:src|href)\s*=\s*["']https?:\/\//i);
if (external) throw new Error(`build: external reference in the page: ${external[0]}`);

await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, html, 'utf8');
console.log(`dist/jalons.html  ${(Buffer.byteLength(html) / 1024).toFixed(1)} kB`);
