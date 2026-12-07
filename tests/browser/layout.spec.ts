import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

async function geometry(page: Page) {
  return page.evaluate(() => {
    const rect = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect().toJSON() as {
        top: number;
        bottom: number;
        left: number;
        right: number;
        width: number;
        height: number;
      };
    const shell = document.querySelector('#rail-shell')!;
    const rail = document.querySelector('#rail-scroll')!;
    return {
      shell: rect('#rail-shell'),
      rail: rect('#rail-scroll'),
      account: rect('#account'),
      nav: rect('nav'),
      primary: rect('[data-cleanx-primary]'),
      content: rect('#timeline-cap'),
      post: rect('[aria-label="Post"]'),
      shellOverflow: shell.scrollHeight - shell.clientHeight,
      railOverflow: rail.scrollHeight - rail.clientHeight,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      viewport: { width: innerWidth, height: innerHeight },
    };
  });
}

for (const layout of ['classic', 'modern']) {
  test(`${layout}: account follows navigation, centers as a group, and remains accessible on short screens`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(layout);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/alice');
      const original = await page.locator('#rail-position').innerHTML();
      await setPreferences(app.settings, {
        minimalLayout: true,
        hideGrokDrawer: true,
      });
      await expect
        .poll(
          async () =>
            (await geometry(page)).account.top -
            (await geometry(page)).nav.bottom,
        )
        .toBeLessThanOrEqual(24);
      for (const centerNavigation of [false, true]) {
        await setPreferences(app.settings, { centerNavigation });
        await expect
          .poll(async () => (await geometry(page)).shellOverflow)
          .toBeLessThanOrEqual(1);
        const g = await geometry(page);
        expect(g.railOverflow).toBeLessThanOrEqual(1);
        expect(g.account.bottom).toBeLessThan(916);
        if (centerNavigation) {
          await expect
            .poll(async () => {
              const current = await geometry(page);
              return Math.abs(
                (current.rail.top + current.account.bottom) / 2 - 458,
              );
            })
            .toBeLessThan(24);
        }
      }
      await page.locator('#account').click();
      await expect(
        page.getByRole('menuitem', { name: 'Log out' }),
      ).toBeVisible();
      await page.locator('[aria-label="Post"]').click();
      await expect(
        page.getByRole('textbox', { name: 'Post text' }),
      ).toBeVisible();
      await page
        .locator('#composer')
        .evaluate((dialog: HTMLDialogElement) => dialog.close());
      await page.setViewportSize({ width: 1280, height: 420 });
      await expect
        .poll(async () => (await geometry(page)).railOverflow)
        .toBeGreaterThan(0);
      const short = await geometry(page);
      expect(short.shellOverflow).toBeLessThanOrEqual(1);
      expect(short.account.bottom).toBeLessThanOrEqual(420);
      await page.locator('nav a').last().focus();
      await expect(page.locator('nav a').last()).toBeInViewport();
      await page.locator('#account').focus();
      await expect(page.locator('#account')).toBeInViewport();
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(page.locator('[aria-label="Post"]')).not.toHaveCSS(
        'position',
        'fixed',
      );
      await expect
        .poll(() =>
          page
            .locator('#rail-shell')
            .evaluate((el) => el.scrollHeight - el.clientHeight),
        )
        .toBeLessThanOrEqual(1);
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      expect(await page.locator('#rail-position').innerHTML()).toBe(original);
    } finally {
      await app.close();
    }
  });

  test(`${layout}: width expands real content, centers in the viewport, and floats the native Post action`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(layout);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/alice');
      await setPreferences(app.settings, {
        minimalLayout: true,
        hideGrokDrawer: true,
        timelineWidth: 600,
      });
      for (const width of [600, 800, 1000]) {
        await setPreferences(app.settings, { timelineWidth: width });
        await expect
          .poll(async () => (await geometry(page)).content.width)
          .toBe(width - 2);
        const g = await geometry(page);
        expect(g.primary.width).toBe(width);
        expect(
          Math.abs((g.primary.left + g.primary.right) / 2 - 960),
        ).toBeLessThanOrEqual(1);
        expect(g.post.right).toBe(1904);
        expect(g.post.bottom).toBe(892);
        expect(g.pageOverflow).toBe(0);
        if (layout === 'modern') {
          expect(
            await page
              .locator('#profile-cap')
              .evaluate((el) => el.getBoundingClientRect().width),
          ).toBe(width - 2);
        }
      }
      for (const navigationLabels of ['default', 'always', 'hover', 'never']) {
        await page.setViewportSize({ width: 1280, height: 720 });
        await setPreferences(app.settings, {
          navigationLabels,
          centerNavigation: true,
        });
        await expect
          .poll(async () => (await geometry(page)).pageOverflow)
          .toBe(0);
        await expect
          .poll(async () => {
            const g = await geometry(page);
            return g.primary.left - g.shell.right;
          })
          .toBeGreaterThanOrEqual(16);
        if (navigationLabels === 'hover') {
          await page.locator('#account').hover();
          await expect
            .poll(async () => {
              const g = await geometry(page);
              return g.primary.left - g.shell.right;
            })
            .toBeGreaterThanOrEqual(16);
          await page.mouse.move(1000, 300);
        }
      }
      await page.setViewportSize({ width: 1920, height: 916 });
      await setPreferences(app.settings, { hideGrokDrawer: false });
      await expect(page.locator('#grok-dock')).toBeVisible();
      await expect
        .poll(async () => {
          const post = (await geometry(page)).post;
          const dock = await page.locator('#grok-dock').boundingBox();
          return dock!.y - post.bottom;
        })
        .toBeGreaterThanOrEqual(12);
      await setPreferences(app.settings, { hidePostButton: true });
      await expect(page.locator('[aria-label="Post"]')).toBeHidden();
      await setPreferences(app.settings, {
        hidePostButton: false,
        hideGrokDrawer: true,
      });
      await expect(page.locator('[aria-label="Post"]')).toBeVisible();
      await page.setViewportSize({ width: 800, height: 900 });
      await expect(page.locator('[aria-label="Post"]')).not.toHaveCSS(
        'position',
        'fixed',
      );
      await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
        'width',
        '600px',
      );
      await expect
        .poll(async () => (await geometry(page)).pageOverflow)
        .toBe(0);
      await page.setViewportSize({ width: 1920, height: 916 });
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(page.locator('[aria-label="Post"]')).not.toHaveCSS(
        'position',
        'fixed',
      );
      await expect(page.locator('#timeline-cap')).toHaveCSS('width', '998px');
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await expect(page.locator('#timeline-cap')).toHaveCSS('width', '598px');
    } finally {
      await app.close();
    }
  });
}

test('Grok hiding is limited to collapsed floating launchers across dock variants', async () => {
  const app = await launchCleanX();
  try {
    const html = await layoutFixture('modern');
    await app.context.route('https://x.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/alice');
    await page.evaluate(() => {
      document
        .querySelector('nav')!
        .insertAdjacentHTML(
          'beforeend',
          '<a href="/i/grok" id="nav-grok">Grok</a>',
        );
      document
        .querySelector('#post')!
        .insertAdjacentHTML(
          'beforeend',
          '<button aria-label="Grok" id="post-grok">Ask Grok</button>',
        );
      document
        .querySelector('#profile')!
        .insertAdjacentHTML(
          'beforeend',
          '<button aria-label="Grok" id="profile-grok">Grok</button>',
        );
      document
        .querySelector('#dock')!
        .insertAdjacentHTML(
          'beforeend',
          '<div data-slot="xds-dock-window" data-closed id="label-dock"><div data-slot="xds-dock-launcher"><button aria-label="Open Grok">Grok</button></div></div><div data-slot="xds-dock-window" data-state="closed" id="icon-dock"><button data-slot="xds-dock-launcher"><svg data-icon="icon-grok"></svg></button></div><div data-slot="xds-dock-window" data-closed id="other-dock"><button data-slot="xds-dock-launcher" aria-label="Messages">Messages</button></div>',
        );
    });
    await setPreferences(app.settings, { hideGrokDrawer: true });
    for (const id of ['grok-dock', 'label-dock', 'icon-dock']) {
      await expect(page.locator(`#${id}`)).toBeHidden();
    }
    for (const id of ['nav-grok', 'post-grok', 'profile-grok', 'other-dock']) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
    await page.evaluate(() => {
      document.querySelector('#grok-dock')!.removeAttribute('data-closed');
      document.querySelector('#icon-dock')!.setAttribute('data-state', 'open');
      document
        .querySelector('#grok-dock')!
        .insertAdjacentHTML(
          'beforeend',
          '<textarea aria-label="Ask Grok"></textarea>',
        );
    });
    await expect(page.getByRole('textbox', { name: 'Ask Grok' })).toBeVisible();
    await expect(page.locator('#icon-dock')).toBeVisible();
    await setPreferences(app.settings, { 'hideNav.grok': true });
    await expect(page.locator('#nav-grok')).toBeHidden();
    await expect(page.locator('#post-grok')).toBeVisible();
    // A replacement from X's renderer is picked up without reloading the page.
    await page
      .locator('#label-dock')
      .evaluate((el) => el.replaceWith(el.cloneNode(true)));
    await expect(page.locator('#label-dock')).toBeHidden();
    await setPreferences(app.settings, { enabled: false });
    await expect(page.locator('#label-dock')).toBeVisible();
    await expect(page.locator('#nav-grok')).toBeVisible();
  } finally {
    await app.close();
  }
});
