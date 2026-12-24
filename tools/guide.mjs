// Writes docs/guide-utilisateur.md: the French user guide, from the topics of
// the help the Tracker pack delivers (src/packs/tracker/help). The texts have
// ONE source; tests/packs/help.test.ts fails when the file is out of date.
//   node tools/guide.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INTRO = 'Ce guide est le texte de l’aide intégrée de l’application (touche F1) pour le pack Tracker, en français. Il est produit à partir des rubriques du pack (`src/packs/tracker/help`) : pour le changer, modifiez les rubriques puis lancez `node tools/guide.mjs`. Les noms des vues, des commandes et des champs sont ceux que l’application affiche.';

const out = mkdtempSync(join(tmpdir(), 'jalons-guide-'));
try {
  const file = join(out, 'guide.mjs');
  await build({
    stdin: {
      contents: `import { guideDocument } from './src/domain/help/guide-document';
import { readHelp } from './src/domain/help/topics';
import { HELP_FEATURE } from './src/packs/tracker/help';
export const text = (intro) => guideDocument(readHelp(HELP_FEATURE, 'fr', 'en'), { title: 'Guide utilisateur', intro });`,
      resolveDir: root, loader: 'ts',
    },
    bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'silent',
  });
  const { text } = await import(pathToFileURL(file).href);
  const target = join(root, 'docs', 'guide-utilisateur.md');
  writeFileSync(target, text(INTRO), 'utf8');
  console.log(`guide: wrote ${target}`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
