import { copyFile, mkdir } from 'node:fs/promises';

import { launchCleanX } from '../tests/support/extension.ts';

const app = await launchCleanX();
try {
  await mkdir('release/screenshots', { recursive: true });
  await app.settings.setViewportSize({ width: 1280, height: 800 });
  await app.settings.evaluate(() =>
    chrome.storage.local.set({
      'cleanx.minimalLayout': true,
      'cleanx.hideNav.calls': true,
      'cleanx.hideNav.creatorStudio': true,
      'cleanx.hideBio': true,
      'cleanx.hideMutualFollowers': true,
      'cleanx.hideFollowCount': true,
      'cleanx.hideGrokSummaries': true,
      'cleanx.openSans': true,
    }),
  );
  await app.settings.locator('#minimalLayout:checked').waitFor();
  await app.settings.evaluate(() => document.fonts.ready);
  await app.settings.screenshot({
    path: 'release/screenshots/01-timeline.png',
    animations: 'disabled',
  });
  await app.settings
    .locator('#heading-navigation')
    .evaluate((el) =>
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24),
    );
  await app.settings.screenshot({
    path: 'release/screenshots/02-navigation.png',
    animations: 'disabled',
  });
  await app.settings
    .locator('#heading-interface')
    .evaluate((el) =>
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24),
    );
  await app.settings.screenshot({
    path: 'release/screenshots/03-interface-profile.png',
    animations: 'disabled',
  });
  for (const [selector, filename] of [
    ['#heading-profile', '04-profile'],
    ['.subheading', '05-counts'],
  ]) {
    await app.settings
      .locator(selector)
      .evaluate((el) =>
        window.scrollTo(
          0,
          el.getBoundingClientRect().top + window.scrollY - 24,
        ),
      );
    await app.settings.screenshot({
      path: `release/screenshots/${filename}.png`,
      animations: 'disabled',
    });
  }
  const popup = await app.context.newPage();
  await popup.setViewportSize({ width: 500, height: 590 });
  await popup.goto(`chrome-extension://${app.id}/popup.html`);
  await popup.locator('#enabled:enabled').waitFor();
  await popup.evaluate(() => document.fonts.ready);
  await popup.screenshot({
    path: 'release/screenshots/popup-preview.png',
    animations: 'disabled',
  });
  await copyFile('dist/icons/icon128.png', 'release/store-icon128.png');
  console.log(
    'Saved five 1280×800 store screenshots, a popup preview, and the store icon in release/.',
  );
} finally {
  await app.close();
}
