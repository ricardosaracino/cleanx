import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import {
  closeModal,
  finishModalSamples,
  openModal,
  sampleModalLayout,
  settleModal,
} from '../support/modals.ts';
import { addProfileToolbar } from '../support/profile.ts';

for (const variant of ['classic', 'modern']) {
  for (const path of ['/home', '/alice', '/search']) {
    test(`${variant}: ${path} keeps its layout through composer and modal history`, async () => {
      const app = await launchCleanX();
      try {
        const html = await layoutFixture(variant);
        await app.context.route('https://x.com/**', (route) =>
          route.fulfill({ contentType: 'text/html', body: html }),
        );
        const page = await app.context.newPage();
        await page.setViewportSize({ width: 1920, height: 916 });
        await page.goto(`https://x.com${path}`);
        if (path === '/alice') {
          await addProfileToolbar(page);
        }
        await setPreferences(app.settings, {
          minimalLayout: true,
          timelineWidth: 800,
          trendsOnHome: true,
          hideBio: true,
        });
        await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(1);
        await settleModal(page);
        const baseline = await sampleModalLayout(page);
        expect(baseline.width).toBe(800);
        expect(baseline.sidebar).toBe('hidden');
        if (path === '/search') {
          expect(baseline.sidebarDisplay).toBe('none');
        }
        expect(baseline.profile).toBe(path === '/alice');

        // Exercise the actual Post control, including browser Back/Forward.
        await page.locator('[aria-label="Post"]').click();
        await expect(page).toHaveURL('https://x.com/compose/post');
        await page.getByRole('textbox', { name: 'Post text' }).fill('A draft');
        await page.goBack();
        await expect(page.locator('#composer')).toHaveCount(0);
        await page.goForward();
        await expect(page.locator('#composer')).toBeVisible();
        await page.locator('#close-composer').click();
        await expect(page).toHaveURL(`https://x.com${path}`);

        for (const order of ['url-first', 'dom-first'] as const) {
          await openModal(page, '/compose/tweet', order);
          await page.getByRole('textbox', { name: 'Reply text' }).fill('Reply');
          await expect(page.locator('#modal-frame')).toHaveCSS(
            'width',
            '280px',
          );
          await expect(page.locator('#modal-aside')).toBeVisible();
          if (path === '/alice') {
            await expect(page.locator('#bio')).toBeHidden();
          }

          // Nested modal URLs must never replace the original background route.
          await page.evaluate(() => {
            const nested = document.createElement('dialog');
            nested.id = 'nested-modal';
            nested.innerHTML = '<button>Schedule</button>';
            document.body.append(nested);
            history.pushState({}, '', '/i/flow/schedule');
            nested.showModal();
          });
          await settleModal(page);
          await page.evaluate(() => {
            document.querySelector<HTMLDialogElement>('#nested-modal')!.close();
            document.querySelector('#nested-modal')!.remove();
            history.replaceState({}, '', '/compose/tweet');
            const sidebar = document.querySelector('[data-cleanx-sidebar]')!;
            const replacement = sidebar.cloneNode(true) as Element;
            for (const el of [
              replacement,
              ...replacement.querySelectorAll('*'),
            ]) {
              for (const name of el.getAttributeNames()) {
                if (name.startsWith('data-cleanx-')) {
                  el.removeAttribute(name);
                }
              }
            }
            sidebar.replaceWith(replacement);
          });
          await settleModal(page);
          await closeModal(page, path, order);
        }
        if (path === '/search') {
          await openModal(page, '/alice/status/123/photo/1', 'url-first');
          await closeModal(page, path, 'dom-first');
        }
        const frames = await finishModalSamples(page);
        expect(frames.length).toBeGreaterThan(8);
        for (const frame of frames) {
          expect(frame.width).toBeCloseTo(baseline.width, 0);
          expect(frame.left).toBeCloseTo(baseline.left, 0);
          expect({ ...frame, width: 0, left: 0 }).toEqual({
            ...baseline,
            width: 0,
            left: 0,
          });
        }
      } finally {
        await app.close();
      }
    });
  }

  test(`${variant}: modal layout follows resizing, settings, and pause`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
        trendsOnHome: true,
      });
      await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(1);
      for (const timelineWidth of [600, 800, 1000]) {
        await setPreferences(app.settings, { timelineWidth });
        for (const width of [1920, 1100, 1099, 988]) {
          await page.setViewportSize({ width, height: 916 });
          await settleModal(page);
          const baseline = await sampleModalLayout(page);
          await openModal(page, '/compose/post', 'url-first');
          await closeModal(page, '/home', 'dom-first');
          for (const frame of await finishModalSamples(page)) {
            expect(frame.width).toBeCloseTo(baseline.width, 0);
            expect(frame.left).toBeCloseTo(baseline.left, 0);
            expect(frame.sidebar).toBe('hidden');
          }
        }
      }
      await page.setViewportSize({ width: 1920, height: 916 });
      await openModal(page, '/settings/profile', 'url-first');
      const sidebar = page
        .locator('[data-testid="sidebarColumn"], main ~ aside')
        .first();
      await setPreferences(app.settings, {
        hideSearch: true,
        hideTrends: true,
      });
      await expect(sidebar.locator('form')).toBeHidden();
      await expect(sidebar.locator('#trends')).toBeHidden();
      await expect(
        page.getByRole('textbox', { name: 'Modal search' }),
      ).toBeVisible();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await expect(sidebar).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(sidebar).toBeHidden();
      await expect(page.locator('html')).toHaveAttribute(
        'data-cleanx-route',
        'content minimal home',
      );
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(sidebar).toBeVisible();
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(sidebar).toBeHidden();
      await app.settings.evaluate(() => chrome.storage.local.clear());
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(sidebar).toBeHidden();
      await closeModal(page, '/home', 'dom-first');
    } finally {
      await app.close();
    }
  });

  test(`${variant}: standalone pages and nonmodal portals keep native route behavior`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
      });
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      for (const path of ['/i/chat', '/settings/display', '/compose/post']) {
        await page.goto(`https://x.com${path}`);
        await expect(page.locator('#cleanx-styles')).toBeAttached();
        await settleModal(page);
        const baseline = await sampleModalLayout(page);
        expect(baseline.sidebar).toBe('visible');
        await openModal(page, '/compose/tweet', 'url-first');
        await closeModal(page, path, 'dom-first');
        for (const frame of await finishModalSamples(page)) {
          expect(frame.width).toBeCloseTo(baseline.width, 0);
          expect(frame.sidebar).toBe('visible');
        }
      }
      await page.goto('https://x.com/home');
      await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(1);
      await page.evaluate(() => {
        document.body.insertAdjacentHTML(
          'beforeend',
          '<div role="dialog" aria-modal="false">A nonmodal portal</div><div role="tooltip">A tooltip</div><div role="menu">A menu</div>',
        );
        history.pushState({}, '', '/search');
      });
      await expect(page.locator('html')).toHaveAttribute(
        'data-cleanx-route',
        'content minimal search',
      );
      await expect(
        page.locator('[data-testid="sidebarColumn"], main ~ aside'),
      ).toBeHidden();
      await page.evaluate(() => history.pushState({}, '', '/i/chat'));
      await expect(
        page.locator('[data-testid="sidebarColumn"], main ~ aside'),
      ).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await openModal(page, '/compose/post', 'url-first');
      // A real page replaces the retained content even if a closing portal lingers.
      await page.evaluate(() => {
        const primary = document.querySelector(
          '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
        )!;
        primary.innerHTML =
          '<form><textarea aria-label="Standalone post"></textarea></form>';
        primary.removeAttribute('inert');
        primary.removeAttribute('aria-hidden');
      });
      await expect(page.locator('html')).toHaveAttribute(
        'data-cleanx-route',
        '',
      );
      await expect(
        page.locator('[data-testid="sidebarColumn"], main ~ aside').first(),
      ).toBeVisible();
      await expect(
        page.getByRole('textbox', { name: 'Standalone post' }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });
}
