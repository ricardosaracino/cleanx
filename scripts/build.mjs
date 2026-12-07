import {
  cp,
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, context } from 'esbuild';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'dist');
// Only this repository's generated dist directory can be removed. Never follow a linked output directory.
if (
  dirname(output) !== root ||
  (await lstat(output).catch(() => null))?.isSymbolicLink()
) {
  throw new Error('Unsafe build output path');
}
await rm(output, { recursive: true, force: true });
await mkdir(join(output, 'icons'), { recursive: true });
await mkdir(join(output, 'fonts'), { recursive: true });
await mkdir(join(output, 'licenses'), { recursive: true });
const manifest = JSON.parse(
  await readFile(join(root, 'manifest.json'), 'utf8'),
);
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  throw new Error('Manifest and package versions must match');
}
await cp(join(root, 'manifest.json'), join(output, 'manifest.json'));
const template = await readFile(join(root, 'src/ui/settings.html'), 'utf8');
await writeFile(
  join(output, 'popup.html'),
  template.replace('data-surface="options"', 'data-surface="popup"'),
);
await writeFile(join(output, 'options.html'), template);
await cp(join(root, 'src/ui/settings.css'), join(output, 'settings.css'));
await cp(join(root, 'src/ui/privacy.html'), join(output, 'privacy.html'));
for (const file of ['cleanx.svg', 'favicon.ico']) {
  await cp(join(root, 'assets', file), join(output, 'icons', file));
}
const fontDir = join(root, 'node_modules/@fontsource-variable/open-sans');
let fontCSS = '';
for (const variant of ['wght.css', 'wght-italic.css']) {
  fontCSS += await readFile(join(fontDir, variant), 'utf8');
}
fontCSS = fontCSS.replaceAll('./files/', './fonts/');
await writeFile(join(output, 'fonts.css'), fontCSS);
for (const file of await readdir(join(fontDir, 'files'))) {
  if (/-wght-(normal|italic)\.woff2$/.test(file)) {
    await cp(join(fontDir, 'files', file), join(output, 'fonts', file));
  }
}
await cp(join(fontDir, 'LICENSE'), join(output, 'licenses/Open-Sans-OFL.txt'));
await cp(
  join(root, 'assets/licenses/Minimal-Twitter-MIT.txt'),
  join(output, 'licenses/Minimal-Twitter-MIT.txt'),
);
for (const size of [16, 32, 48, 128]) {
  let image = sharp(join(root, 'assets/cleanx.svg')).resize(
    size === 128 ? 96 : size,
    size === 128 ? 96 : size,
  );
  if (size === 128) {
    image = image.extend({
      top: 16,
      bottom: 16,
      left: 16,
      right: 16,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  }
  await image.png().toFile(join(output, 'icons', `icon${size}.png`));
}

const shared = {
  bundle: true,
  target: 'chrome120',
  minify: !process.argv.includes('--watch'),
  legalComments: 'eof',
  logLevel: 'info',
};
const jobs = [
  {
    ...shared,
    entryPoints: [join(root, 'src/content/index.ts')],
    outfile: join(output, 'content.js'),
    format: 'iife',
    define: { __CLEANX_FONT_CSS__: JSON.stringify(fontCSS) },
  },
  {
    ...shared,
    entryPoints: [join(root, 'src/ui/settings.ts')],
    outfile: join(output, 'settings.js'),
    format: 'esm',
  },
];
if (process.argv.includes('--watch')) {
  for (const job of jobs) {
    const ctx = await context(job);
    await ctx.watch();
  }
  console.log(
    'Watching TypeScript. Rerun npm run dev after changing static HTML, CSS, or the manifest. Reload CleanX in chrome://extensions after a rebuild.',
  );
} else {
  await Promise.all(jobs.map((job) => build(job)));
  console.log('CleanX built in dist/');
}
