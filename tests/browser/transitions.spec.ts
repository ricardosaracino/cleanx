import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

for (const variant of ['classic', 'modern']) {
  test(`${variant}: replacement panels stay hidden from insertion through staged page mounts`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
        trendsOnHome: true,
      });
      await expect(page.locator('form[role=search]')).toBeVisible();
      await expect(page.locator('#trends')).toBeVisible();
      await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(1);

      const samples = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        const cleanClone = (element: Element) => {
          const clone = element.cloneNode(true) as Element;
          for (const el of [clone, ...clone.querySelectorAll('*')]) {
            for (const name of el.getAttributeNames()) {
              if (name.startsWith('data-cleanx-')) {
                el.removeAttribute(name);
              }
            }
          }
          return clone;
        };
        const primary = document.querySelector('[data-cleanx-primary]')!;
        const parent = primary.parentElement!;
        const sidebar = document.querySelector('[data-cleanx-sidebar]')!;
        let nextSidebar = cleanClone(sidebar);
        const nextPrimary = cleanClone(primary);
        const style = document.querySelector('#cleanx-styles')!;
        const css = style.textContent;
        const sheet = (style as HTMLStyleElement).sheet;
        const writes: MutationRecord[] = [];
        const observer = new MutationObserver((records) =>
          writes.push(...records),
        );
        observer.observe(style, {
          childList: true,
          characterData: true,
          subtree: true,
        });
        const snapshots: Array<{
          stage: string;
          live: string;
          trends: string;
        }> = [];
        const capture = (stage: string) =>
          snapshots.push({
            stage,
            live: getComputedStyle(nextSidebar.querySelector('#live-on-x')!)
              .visibility,
            trends: getComputedStyle(nextSidebar.querySelector('#trends')!)
              .visibility,
          });

        history.pushState({}, '', '/alice');
        primary.remove();
        nextSidebar.insertAdjacentHTML(
          'beforeend',
          '<section style="visibility:visible"><div id="live-on-x" style="visibility:visible">Live on X</div></section>',
        );
        sidebar.replaceWith(nextSidebar);
        capture('insertion without primary');
        await frame();
        capture('first frame without primary');
        parent.prepend(nextPrimary);
        capture('primary insertion');
        await frame();
        capture('first complete frame');
        nextSidebar.querySelector('#live-on-x')!.outerHTML =
          '<div id="live-on-x" style="visibility:visible">Late Live on X</div>';
        capture('late panel');
        await frame();
        capture('first late frame');
        // Replace the entire content shell as well, with its main column still
        // absent. There are no CleanX markers left to identify this new sidebar.
        const shell = nextPrimary.matches('main')
          ? parent
          : parent.closest('main')!;
        const nextShell = cleanClone(shell);
        const stagedPrimary = nextShell.querySelector(
          '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
        )!;
        const stagedParent = stagedPrimary.parentElement!;
        stagedPrimary.remove();
        nextSidebar = nextShell.querySelector(
          '[data-testid="sidebarColumn"], :scope > aside',
        )!;
        shell.replaceWith(nextShell);
        capture('new shell without primary');
        await frame();
        capture('first new shell frame');
        stagedParent.prepend(stagedPrimary);
        await frame();
        capture('new shell complete');
        observer.disconnect();
        const stable =
          style.textContent === css &&
          (style as HTMLStyleElement).sheet === sheet &&
          writes.length === 0;
        style.remove();
        document.querySelector('#cleanx-layout-styles')?.remove();
        await frame();
        capture('stylesheet recovery');
        return {
          snapshots,
          stable,
          restored: document.querySelector('#cleanx-styles') === style,
        };
      });
      for (const sample of samples.snapshots) {
        expect(sample.live, sample.stage).toBe('hidden');
        expect(sample.trends, sample.stage).toBe('hidden');
      }
      expect(samples.stable).toBe(true);
      expect(samples.restored).toBe(true);
      await expect(page.locator('form[role=search]')).toBeVisible();
      await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
        'width',
        '800px',
      );
      await expect(page.locator('#timeline-cap')).toHaveCSS('width', '798px');
      const idleWrites = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        await frame();
        await frame();
        let writes = 0;
        const observer = new MutationObserver((records) => {
          writes += records.filter(
            (record) =>
              record.attributeName?.startsWith('data-cleanx-') ||
              (record.target instanceof Element &&
                !!record.target.closest(
                  '#cleanx-styles, #cleanx-layout-styles',
                )),
          ).length;
        });
        observer.observe(document, {
          subtree: true,
          attributes: true,
          childList: true,
          characterData: true,
        });
        for (let i = 0; i < 8; i++) {
          await frame();
        }
        observer.disconnect();
        return writes;
      });
      expect(idleWrites).toBe(0);
    } finally {
      await app.close();
    }
  });

  test(`${variant}: route gates preserve exceptions, history, space limits, and cleanup`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
        trendsOnHome: true,
      });
      await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(1);
      await expect(page.locator('#trends')).toBeVisible();
      const transitions = await page.evaluate(async () => {
        const sidebar = document.querySelector('[data-cleanx-sidebar]')!;
        sidebar.insertAdjacentHTML(
          'beforeend',
          '<section id="other-panel" style="visibility:visible">Live on X</section>',
        );
        // An unrelated portal aside must never be swept up by sidebar rules.
        document.body.insertAdjacentHTML(
          'beforeend',
          '<div role="dialog"><aside id="portal-panel">Dialog content</aside></div>',
        );
        const paths = [
          '/alice',
          '/search?q=cleanx',
          '/i/chat',
          '/i/grok',
          '/settings/display',
          '/compose/post',
          '/notifications',
          '/home',
          '/alice',
        ];
        const samples = [];
        for (const path of paths) {
          if (path === '/compose/post') {
            // Standalone compose replaces the page; a composer overlay retains it.
            const primary = document.querySelector(
              '[data-cleanx-primary], [data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
            )!;
            primary.replaceWith(primary.cloneNode(true));
          }
          history.pushState({}, '', path);
          const immediate = getComputedStyle(
            document.querySelector('#other-panel')!,
          ).visibility;
          await new Promise(requestAnimationFrame);
          samples.push({
            path,
            immediate,
            painted: getComputedStyle(document.querySelector('#other-panel')!)
              .visibility,
            trends: getComputedStyle(document.querySelector('#trends')!)
              .visibility,
          });
        }
        // Several URL changes in a single task must use the final route.
        history.pushState({}, '', '/search');
        history.pushState({}, '', '/home');
        history.replaceState({}, '', '/alice/media');
        await new Promise(requestAnimationFrame);
        samples.push({
          path: '/alice/media',
          immediate: getComputedStyle(document.querySelector('#other-panel')!)
            .visibility,
          painted: getComputedStyle(document.querySelector('#other-panel')!)
            .visibility,
          trends: getComputedStyle(document.querySelector('#trends')!)
            .visibility,
        });
        return samples;
      });
      for (const sample of transitions) {
        const native = /^\/(?:search|settings|compose|i\/)/.test(sample.path);
        expect(sample.immediate, sample.path).toBe(
          native ? 'visible' : 'hidden',
        );
        expect(sample.painted, sample.path).toBe(native ? 'visible' : 'hidden');
        expect(sample.trends, sample.path).toBe(
          native || sample.path === '/home' ? 'visible' : 'hidden',
        );
      }
      await expect(page.locator('#portal-panel')).toBeVisible();
      const historyFrames = await page.evaluate(async () => {
        const move = async (direction: 'back' | 'forward') => {
          const changed = new Promise<void>((resolve) =>
            window.addEventListener('popstate', () => resolve(), {
              once: true,
            }),
          );
          history[direction]();
          await changed;
          await new Promise(requestAnimationFrame);
          return getComputedStyle(document.querySelector('#other-panel')!)
            .visibility;
        };
        return [await move('back'), await move('forward')];
      });
      expect(historyFrames).toEqual(['visible', 'hidden']);
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await expect(page.locator('#trends')).toBeVisible();
      await setPreferences(app.settings, {
        hideSearch: true,
        hideTrends: true,
      });
      await expect(page.locator('form[role=search]')).toBeHidden();
      await expect(page.locator('#trends')).toBeHidden();
      await setPreferences(app.settings, {
        hideSearch: false,
        hideTrends: false,
      });
      await page.setViewportSize({ width: 1200, height: 916 });
      await expect(page.locator('form[role=search]')).toBeHidden();
      await expect(page.locator('#trends')).toBeHidden();
      await page.setViewportSize({ width: 1920, height: 916 });
      await expect(page.locator('form[role=search]')).toBeVisible();
      await expect(page.locator('#trends')).toBeVisible();
      await setPreferences(app.settings, { enabled: false });
      await page.evaluate(async () => {
        history.pushState({}, '', '/bob');
        document.querySelector('#other-panel')!.textContent =
          'Changed while paused';
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      await expect(page.locator('#other-panel')).toBeVisible();
      expect(
        await page
          .locator('html')
          .evaluate((el) =>
            el
              .getAttributeNames()
              .filter((name) => name.startsWith('data-cleanx-')),
          ),
      ).toEqual([]);
      await expect(
        page.locator('#cleanx-styles, #cleanx-layout-styles'),
      ).toHaveCount(0);
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#other-panel')).toBeHidden();
      await app.settings.evaluate(async () => chrome.storage.local.clear());
      await expect(page.locator('#other-panel')).toBeVisible();
      await expect(
        page.locator('#cleanx-styles, #cleanx-layout-styles'),
      ).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}
