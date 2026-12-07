import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

import { unzipSync, zipSync } from 'fflate';
import sharp from 'sharp';

const root = resolve('dist');
const manifest = JSON.parse(
  await readFile(join(root, 'manifest.json'), 'utf8'),
);
if (
  manifest.manifest_version !== 3 ||
  manifest.key ||
  manifest.permissions.join(',') !== 'storage'
) {
  throw new Error('Unexpected production manifest permissions or key');
}
const expectedHosts = [
  'https://x.com/*',
  'https://twitter.com/*',
  'https://mobile.twitter.com/*',
];
if (
  JSON.stringify(manifest.content_scripts[0].matches) !==
  JSON.stringify(expectedHosts)
) {
  throw new Error('Unexpected site access');
}
const resources = [
  manifest.action.default_popup,
  manifest.options_ui.page,
  ...Object.values(manifest.icons),
  ...manifest.content_scripts.flatMap((script) => [
    ...(script.js ?? []),
    ...(script.css ?? []),
  ]),
];
for (const resource of resources) {
  const file = resolve(root, resource);
  if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) {
    throw new Error(`Missing or invalid manifest resource: ${resource}`);
  }
}
for (const [size, file] of Object.entries(manifest.icons)) {
  const meta = await sharp(join(root, file)).metadata();
  if (
    meta.width !== Number(size) ||
    meta.height !== Number(size) ||
    meta.format !== 'png'
  ) {
    throw new Error(`Invalid icon: ${file}`);
  }
}
const files = {};

async function collect(directory) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort(
    (a, b) => a.name.localeCompare(b.name),
  )) {
    if (entry.isSymbolicLink()) {
      throw new Error('Package must not contain symbolic links');
    }
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collect(full);
    } else {
      const name = relative(root, full).split(sep).join('/');
      if (/\.(map|ts|zip)$/.test(name)) {
        throw new Error(`Unexpected build artifact: ${name}`);
      }
      files[name] = [
        new Uint8Array(await readFile(full)),
        { mtime: new Date('2026-01-01T00:00:00Z') },
      ];
    }
  }
}

await collect(root);
const archive = zipSync(files, { level: 9 });
const check = unzipSync(archive);
if (
  !check['manifest.json'] ||
  Object.keys(check).length !== Object.keys(files).length
) {
  throw new Error('ZIP validation failed');
}
await mkdir('release', { recursive: true });
const filename = `cleanx-${manifest.version}.zip`;
await writeFile(join('release', filename), archive);
await writeFile(
  join('release', `${filename}.sha256`),
  `${createHash('sha256').update(archive).digest('hex')}  ${filename}\n`,
);
console.log(
  `Created release/${filename} (${Object.keys(files).length} files, ${(archive.length / 1024).toFixed(0)} KiB). Manifest and icons validated.`,
);
