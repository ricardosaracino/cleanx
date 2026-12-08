import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import { addNavigationCases, renderContentPage } from '../support/rollouts.ts';

for (const variant of ['classic', 'modern']) {
  test(`${variant}: Icons covers buttons, profile, and the account without hiding menu text`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await addNavigationCases(page);
      const native = await page.locator('#rail-position').innerHTML();
      const labels = [
        '#chat-label',
        '#more-label',
        '#profile-label',
        '#account-copy',
        '#account-indicator',
      ];
      for (const minimalLayout of [false, true]) {
        await setPreferences(app.settings, {
          minimalLayout,
          navigationLabels: 'never',
        });
        for (const label of labels) {
          await expect(page.locator(label)).toBeHidden();
        }
        for (const name of ['Chat', 'More']) {
          await expect(
            page.getByRole('button', { name, exact: true }),
          ).toBeVisible();
        }
        await expect(page.locator('#nav-profile')).toHaveAccessibleName(
          'Profile',
        );
        await expect(page.locator('#account .x-avatar')).toBeVisible();
        await expect(page.locator('#nav-chat svg')).toBeVisible();
        await page.getByRole('button', { name: 'More', exact: true }).click();
        await expect(
          page.getByRole('menuitem', { name: 'Settings and privacy' }).last(),
        ).toBeVisible();
        await page.locator('#account').click();
        await expect(
          page.getByRole('menuitem', { name: 'Log out' }).last(),
        ).toBeVisible();
        await setPreferences(app.settings, { navigationLabels: 'always' });
        for (const label of labels) {
          await expect(page.locator(label)).toHaveCSS('opacity', '1');
          await expect(page.locator(label)).toBeVisible();
        }
        await setPreferences(app.settings, { navigationLabels: 'hover' });
        await page.mouse.move(1200, 100);
        await page.locator('#account').evaluate((el: HTMLElement) => el.blur());
        await expect(page.locator('#account-copy')).toHaveCSS('opacity', '0');
        await page.locator('#account .x-avatar').hover();
        await expect(page.locator('#account-copy')).toHaveCSS('opacity', '1');
        await expect(page.locator('#chat-label')).toHaveCSS('opacity', '0');
        await page.locator('#nav-chat svg').hover();
        await expect(page.locator('#chat-label')).toHaveCSS('opacity', '1');
        await expect(page.locator('#account-copy')).toHaveCSS('opacity', '0');
        await setPreferences(app.settings, {
          navigationLabels: 'default',
          minimalLayout: false,
        });
        await expect(page.locator('#chat-label')).toBeVisible();
        await expect
          .poll(() => page.locator('#rail-position').innerHTML())
          .toBe(native);
      }
      await setPreferences(app.settings, { navigationLabels: 'never' });
      await expect(page.locator('#chat-label')).toBeHidden();
      await page.locator('#nav-chat').evaluate((el) => {
        el.innerHTML =
          '<svg data-icon="icon-chat"></svg><span id="chat-label">Chat updated</span>';
      });
      await expect(page.locator('#nav-chat')).toHaveAccessibleName(
        'Chat updated',
      );
      await expect(page.locator('#chat-label')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#chat-label')).toBeVisible();
      await expect(page.locator('#nav-chat')).not.toHaveAttribute('aria-label');
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#chat-label')).toBeHidden();
      await page
        .locator('#nav-chat')
        .evaluate((el) => el.setAttribute('aria-label', 'Open Chat'));
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#nav-chat')).toHaveAccessibleName('Open Chat');
    } finally {
      await app.close();
    }
  });

  test(`${variant}: selected width reaches content pages and respects native sidebars`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      const routes = [
        '/home',
        '/alice',
        '/alice/media',
        '/alice/with_replies',
        '/notifications',
        '/notifications/mentions',
        '/explore',
        '/i/bookmarks',
        '/i/lists/123',
        '/i/communities',
        '/alice/status/123',
        '/search?q=example',
      ];
      for (const minimalLayout of [false, true]) {
        await setPreferences(app.settings, {
          minimalLayout,
          hideGrokDrawer: true,
        });
        for (const path of routes) {
          await renderContentPage(page, path);
          for (const width of [600, 800, 1000]) {
            await setPreferences(app.settings, { timelineWidth: width });
            for (const selector of [
              '#page-shell',
              '#page-header',
              '#page-tabs',
              '#page-feed',
              '#content-row',
            ]) {
              await expect(page.locator(selector)).toHaveCSS(
                'width',
                `${width - 2}px`,
              );
            }
            if (/^\/alice(?:\/media|\/with_replies)?$/.test(path)) {
              await expect(page.locator('#profile-shell')).toHaveCSS(
                'width',
                `${width - 2}px`,
              );
              await expect(page.locator('.profile-header .x-avatar')).toHaveCSS(
                'width',
                '40px',
              );
            }
            await expect(page.locator('#component-card')).toHaveCSS(
              'max-width',
              '300px',
            );
            await expect(page.locator('#post-media')).toHaveCSS(
              'width',
              '160px',
            );
            await expect(page.locator('#post-media')).toHaveCSS(
              'height',
              '90px',
            );
            await expect(page.locator('#width-dialog')).toHaveCSS(
              'width',
              '280px',
            );
          }
        }
        await expect(page.locator('form[role=search]')).toBeVisible({
          visible: !minimalLayout,
        });
        for (const width of [1280, 1040]) {
          await page.setViewportSize({ width, height: 720 });
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth - innerWidth,
              ),
            )
            .toBeLessThanOrEqual(1);
          // Minimal layout hides Search's sidebar at every viewport size.
          await expect(page.locator('form[role=search]')).toBeVisible({
            visible: !minimalLayout,
          });
          expect(
            await page
              .locator('#page-shell')
              .evaluate((el) => el.getBoundingClientRect().width),
          ).toBeLessThanOrEqual(998);
          await page.setViewportSize({ width: 1920, height: 916 });
          await expect(page.locator('#page-shell')).toHaveCSS('width', '998px');
        }
        await page.setViewportSize({ width: 800, height: 900 });
        await expect(page.locator('#page-shell')).toHaveCSS('width', '598px');
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          )
          .toBeLessThanOrEqual(1);
        await page.setViewportSize({ width: 1920, height: 916 });
      }
      for (const route of [
        '/i/chat',
        '/messages',
        '/settings/profile',
        '/i/grok',
        '/i/flow/login',
        '/compose/post',
      ]) {
        await renderContentPage(page, route);
        await expect(page.locator('[data-cleanx-content-width]')).toHaveCount(
          0,
        );
        await expect(page.locator('#page-shell')).toHaveCSS('width', '598px');
        await expect(page.locator('#page-shell')).toHaveCSS(
          'max-width',
          '600px',
        );
      }
      await renderContentPage(page, '/notifications');
      await expect(page.locator('#page-shell')).toHaveCSS('width', '998px');
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await expect(page.locator('#page-shell')).toHaveCSS('max-width', '600px');
    } finally {
      await app.close();
    }
  });
}

test('Grok launchers hide through nested wrappers and missing state, while conversations and post actions remain', async () => {
  const app = await launchCleanX();
  try {
    const html = await layoutFixture('modern');
    await app.context.route('https://x.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/alice');
    await page.evaluate(() => {
      // Open conversations live in a fixed dock, outside the navigation rail.
      document.querySelector<HTMLElement>('#dock')!.style.cssText =
        'position:fixed;right:16px;bottom:16px;display:flex;gap:12px;z-index:10';
      document.querySelector('#dock')!.innerHTML = `
        <div data-slot="xds-dock-window" data-closed id="nested-grok"><div><button data-slot="xds-dock-launcher" aria-label="Grok"><svg data-icon="icon-logo-grok"></svg></button></div></div>
        <div data-slot="xds-dock-window" id="stateless-grok"><div><button data-slot="xds-dock-launcher"><svg data-icon="icon-grok"></svg></button></div></div>
        <div data-slot="xds-dock-window" id="chat-dock" data-state="open"><button data-slot="xds-dock-launcher" aria-label="Messages">Messages</button><textarea aria-label="Chat message"></textarea></div>
        <button aria-label="Grok" id="direct-grok">Grok</button>
        <button id="chat-launcher" aria-label="Chat launcher" style="position:fixed;right:16px;bottom:16px;width:56px;height:56px">Chat</button>`;
      document.body.insertAdjacentHTML(
        'beforeend',
        `
        <div id="portal-grok" style="position:fixed;right:16px;bottom:16px;width:56px;height:56px"><button aria-label="Ask Grok"><svg data-icon="icon-logo-grok"></svg></button></div>
        <div data-testid="GrokDrawer" id="legacy-grok"><div data-testid="GrokDrawerHeader"><div><button aria-label="Grok"><svg></svg></button></div></div></div>`,
      );
      document
        .querySelector('#profile')!
        .insertAdjacentHTML(
          'beforeend',
          '<button aria-label="Grok" id="profile-action">Grok</button>',
        );
      document
        .querySelector('#post')!
        .insertAdjacentHTML(
          'beforeend',
          '<button aria-label="Grok" id="post-action">Grok</button>',
        );
    });
    await setPreferences(app.settings, {
      hideGrokDrawer: true,
      minimalLayout: true,
    });
    for (const id of [
      'nested-grok',
      'stateless-grok',
      'portal-grok',
      'legacy-grok',
      'direct-grok',
    ]) {
      await expect(page.locator(`#${id}`)).toBeHidden();
    }
    for (const id of ['chat-dock', 'profile-action', 'post-action']) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
    await expect(
      page.getByRole('textbox', { name: 'Chat message' }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.querySelector('#chat-launcher')!.getBoundingClientRect()
              .top -
            document
              .querySelector('[data-cleanx-compose]')!
              .getBoundingClientRect().bottom,
        ),
      )
      .toBeGreaterThanOrEqual(12);
    await page.evaluate(() => {
      const window = document.querySelector('#stateless-grok')!;
      window.setAttribute('data-state', 'open');
      window.insertAdjacentHTML(
        'beforeend',
        '<div role="log">Conversation</div><textarea aria-label="Ask Grok"></textarea><button id="grok-close">Close</button>',
      );
      document.querySelector('#grok-close')!.addEventListener('click', () => {
        window.querySelector('[role=log]')!.remove();
        window.querySelector('textarea')!.remove();
        window.querySelector('#grok-close')!.remove();
        window.removeAttribute('data-state');
      });
    });
    await expect(page.getByRole('textbox', { name: 'Ask Grok' })).toBeVisible();
    await page.locator('#grok-close').click();
    await expect(page.locator('#stateless-grok')).toBeHidden();
    await page.evaluate(() => {
      history.pushState({}, '', '/notifications');
      document.querySelector('#nested-grok')!.outerHTML =
        '<div data-slot="xds-dock-window" id="nested-grok"><div><button data-slot="xds-dock-launcher" aria-label="Open Grok">Grok</button></div></div>';
    });
    await expect(page.locator('#nested-grok')).toBeHidden();
    await setPreferences(app.settings, { hideGrokDrawer: false });
    for (const id of [
      'nested-grok',
      'stateless-grok',
      'portal-grok',
      'legacy-grok',
      'direct-grok',
    ]) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
  } finally {
    await app.close();
  }
});
