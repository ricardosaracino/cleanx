import { createHash, generateKeyPairSync } from 'node:crypto';
import { cp, lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { chromium } from '@playwright/test';

export async function launchCleanX(
  options: { referencePath?: string; referenceFirst?: boolean } = {},
) {
  const temporary = await mkdtemp(join(tmpdir(), 'cleanx-test-'));
  const extension = join(temporary, 'extension');
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(
    await readFile(join(extension, 'manifest.json'), 'utf8'),
  );
  // A test-only public key provides the extension ID without introducing a background worker or permissions.
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = publicKey.export({ format: 'der', type: 'spki' });
  manifest.key = key.toString('base64');
  const id = [...createHash('sha256').update(key).digest('hex').slice(0, 32)]
    .map((char) => String.fromCharCode(97 + parseInt(char, 16)))
    .join('');
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  const extensions = [extension];
  if (options.referencePath) {
    const reference = join(temporary, 'reference');
    await cp(resolve(options.referencePath), reference, { recursive: true });
    if (options.referenceFirst) {
      extensions.unshift(reference);
    } else {
      extensions.push(reference);
    }
  }
  const context = await chromium.launchPersistentContext(
    join(temporary, 'profile'),
    {
      channel: 'chromium',
      headless: true,
      viewport: { width: 1440, height: 1000 },
      args: [
        `--disable-extensions-except=${extensions.join(',')}`,
        `--load-extension=${extensions.join(',')}`,
      ],
    },
  );
  const settings = await context.newPage();
  await settings.goto(`chrome-extension://${id}/options.html`);
  await settings.locator('#enabled:enabled').waitFor();
  return {
    context,
    id,
    settings,
    async close() {
      await context.close();
      if (
        dirname(resolve(temporary)) !== resolve(tmpdir()) ||
        !basename(temporary).startsWith('cleanx-test-') ||
        (await lstat(temporary)).isSymbolicLink()
      ) {
        throw new Error('Unsafe test cleanup path');
      }
      await rm(temporary, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      });
    },
  };
}
