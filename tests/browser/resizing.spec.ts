import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import {
  layoutFixture,
  nestedClassicFixture,
  setPreferences,
} from '../support/layout.ts';
import { renderContentPage } from '../support/rollouts.ts';

for (const variant of ['classic', 'modern']) {
  test(`${variant}: resizing keeps the sidebar hidden and the full column painted`, async () => {
    test.setTimeout(60_000);
    const app = await launchCleanX();
    try {
      const html = await (variant === 'classic'
        ? nestedClassicFixture()
        : layoutFixture(variant));
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1089, height: 916 });
      await page.goto('https://x.com/alice');
      await renderContentPage(page, '/alice');
      const sidebar = page.locator(
        '[data-testid="sidebarColumn"], main ~ aside',
      );
      // The fixture must expose the bug: X still shows its native sidebar at
      // this width. CleanX is responsible for hiding it when enabled.
      await expect(sidebar).toBeVisible();
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(sidebar).toBeHidden();

      const widths = [1920, 1357, 1100, 1099, 1089, 1024, 988, 987];
      for (const timelineWidth of [null, 600, 950, 1000]) {
        await setPreferences(app.settings, { timelineWidth });
        for (const width of [...widths, ...[...widths].reverse()]) {
          await page.setViewportSize({ width, height: 916 });
          if (variant === 'classic') {
            await page.evaluate(
              (cap) => {
                document.documentElement.style.setProperty(
                  '--fixture-route-width',
                  `${cap}px`,
                );
              },
              width >= 1832 ? 1050 : 990,
            );
          }
          await expect(sidebar).toBeHidden();
          await expect
            .poll(
              () =>
                page.evaluate(() => {
                  const row = document.querySelector('#content-row')!;
                  const primary = document.querySelector(
                    '[data-cleanx-primary]',
                  )!;
                  const r = row.getBoundingClientRect();
                  const p = primary.getBoundingClientRect();
                  const main = primary.closest('main')!;
                  let ancestorsFit = true;
                  for (
                    let el = primary.parentElement;
                    el && main.contains(el);
                    el = el.parentElement
                  ) {
                    const bounds = el.getBoundingClientRect();
                    ancestorsFit &&=
                      bounds.right + 1 >= p.right && bounds.left <= p.left + 1;
                  }
                  return {
                    painted: row.contains(
                      document.elementFromPoint(r.right - 4, r.top + 50),
                    ),
                    noOverflow:
                      document.documentElement.scrollWidth <= innerWidth,
                    insideViewport:
                      p.left >= 0 &&
                      p.right <= document.documentElement.clientWidth,
                    ancestorsFit,
                  };
                }),
              {
                message: `${variant}: ${timelineWidth ?? 'Default'}px at ${width}px`,
              },
            )
            .toEqual({
              painted: true,
              noOverflow: true,
              insideViewport: true,
              ancestorsFit: true,
            });
          if (width < 988) {
            await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
              'width',
              '600px',
            );
          }
        }
      }

      await page.setViewportSize({ width: 1089, height: 916 });
      const replacement = await sidebar.evaluate(async (original) => {
        const next = original.cloneNode(true) as Element;
        for (const el of [next, ...next.querySelectorAll('*')]) {
          for (const name of el.getAttributeNames()) {
            if (name.startsWith('data-cleanx-')) {
              el.removeAttribute(name);
            }
          }
        }
        next.insertAdjacentHTML(
          'beforeend',
          '<section style="visibility:visible">Live on X</section>',
        );
        original.replaceWith(next);
        const immediate = getComputedStyle(next).display;
        await new Promise(requestAnimationFrame);
        return [immediate, getComputedStyle(next).display];
      });
      expect(replacement).toEqual(['none', 'none']);

      for (const path of ['/messages', '/settings/display']) {
        await page.evaluate((path) => history.pushState({}, '', path), path);
        await expect(sidebar).toBeVisible();
      }
      await page.evaluate(() => history.pushState({}, '', '/search'));
      await expect(sidebar).toBeHidden();
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await expect(sidebar).toBeHidden();
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(sidebar).toBeVisible();
      await setPreferences(app.settings, {
        minimalLayout: true,
        enabled: false,
      });
      await expect(sidebar).toBeVisible();
      await expect(page.locator('[data-cleanx-classic-wrapper]')).toHaveCount(
        0,
      );
    } finally {
      await app.close();
    }
  });
}
