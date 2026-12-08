import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import { addNavigationCases } from '../support/rollouts.ts';

for (const layout of ['classic', 'modern']) {
  test(`${layout}: hover labels belong to individual controls and ignore empty stack space`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(layout);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 1400 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('https://x.com/home');
      await addNavigationCases(page);
      await page.evaluate(() => {
        const nav = document.querySelector('nav')!;
        // Keep synthetic buttons in native vertical rows as the rail expands.
        nav.style.display = 'flex';
        nav.style.flexDirection = 'column';
        const home = nav.querySelector('a[href="/home"]')!;
        home.id = 'nav-home';
        home.querySelector('.nav-text, .text-headline2')!.id = 'home-label';
        nav.insertAdjacentHTML(
          'beforeend',
          `<button id="nav-direct" style="color:rgb(23,45,67);font-size:17px;white-space:nowrap"><svg><path id="direct-path" fill="currentColor" d="M0 0h10v10H0z"></path></svg>Direct<span id="direct-badge" data-unread-count="3" style="font-size:11px">3</span></button><button id="nav-unknown">Help</button>`,
        );
      });
      const labels = [
        ['#nav-home', '#home-label'],
        ['#nav-chat', '#chat-label'],
        ['#nav-profile', '#profile-label'],
        ['#nav-more', '#more-label'],
        ['#account', '#account-copy'],
        ['#account', '#account-indicator'],
      ] as const;
      let directHost = page.locator('#nav-direct');
      const expectLabels = async (active: string | null) => {
        for (const [control, label] of labels) {
          await expect(page.locator(label)).toHaveCSS(
            'opacity',
            control === active ? '1' : '0',
          );
        }
        await expect(directHost).toHaveCSS(
          '-webkit-text-fill-color',
          active === '#nav-direct' ? 'rgb(23, 45, 67)' : 'rgba(0, 0, 0, 0)',
        );
        await expect(page.locator('#rail-shell')).toHaveCSS(
          '--x-sidebar-open',
          active ? '1' : '0',
        );
        await expect(page.locator('#direct-path')).toHaveCSS(
          'fill',
          'rgb(23, 45, 67)',
        );
        await expect(page.locator('#direct-badge')).toHaveCSS(
          '-webkit-text-fill-color',
          'rgb(23, 45, 67)',
        );
        await expect(page.locator('#direct-badge')).toHaveCSS(
          'font-size',
          '11px',
        );
      };
      const blank = { position: { x: 2, y: 2 } };
      for (const minimalLayout of [false, true]) {
        for (const centerNavigation of [false, true]) {
          await setPreferences(app.settings, {
            navigationLabels: 'hover',
            minimalLayout,
            centerNavigation,
          });
          await page.locator('#rail-shell').hover(blank);
          await expectLabels(null);
          await page.locator('#nav-home').hover({ position: { x: 4, y: 4 } });
          await expectLabels('#nav-home');
          await page.locator('#nav-home svg').hover();
          await expectLabels('#nav-home');
          await page.locator('#home-label').hover();
          await expectLabels('#nav-home');
          for (const [target, control] of [
            ['#nav-chat svg', '#nav-chat'],
            ['#nav-more svg', '#nav-more'],
            ['#account .x-avatar', '#account'],
            ['#nav-direct svg', '#nav-direct'],
          ] as const) {
            await page.locator(target).hover();
            await expectLabels(control);
          }
          await page.locator('#nav-unknown').hover();
          await expectLabels(null);
          await expect(page.locator('#nav-unknown')).toBeVisible();
          // Pointer focus must not keep a label open after leaving its button.
          await page.locator('#nav-chat').click();
          await page.locator('#rail-shell').hover(blank);
          await expect(page.locator('#nav-chat')).toBeFocused();
          await expectLabels(null);
          // Real keyboard navigation reveals only the focused item's label.
          for (const [focused, active] of [
            ['#nav-profile', '#nav-profile'],
            ['#nav-direct', '#nav-direct'],
            ['#nav-unknown', null],
            ['#nav-more', '#nav-more'],
            ['[aria-label="Post"]', null],
            ['#account', '#account'],
          ] as const) {
            await page.keyboard.press('Tab');
            await expect(page.locator(focused)).toBeFocused();
            await expectLabels(active);
          }
          await page.locator('#rail-shell').click(blank);
          await expectLabels(null);
        }
      }
      await page.locator('#nav-more').click();
      await page.locator('#rail-shell').hover(blank);
      await expectLabels(null);
      await expect(
        page.getByRole('menuitem', { name: 'Settings and privacy' }),
      ).toBeVisible();
      await expect(
        page.locator('[role="menu"] [data-cleanx-nav-control]'),
      ).toHaveCount(0);
      // A replacement with nested bare text picks up the same hover behavior.
      await page.locator('#nav-direct').evaluate((el) => {
        el.outerHTML = `<button id="nav-direct" style="color:rgb(23,45,67);font-size:17px;white-space:nowrap"><span id="direct-text"><svg><path id="direct-path" fill="currentColor" d="M0 0h10v10H0z"></path></svg>Direct updated<span id="direct-badge" data-unread-count="3" style="font-size:11px">3</span></span></button>`;
      });
      directHost = page.locator('#direct-text');
      await expect(page.locator('#nav-direct')).toHaveAccessibleName(
        'Direct updated',
      );
      await expectLabels(null);
      await page.locator('#nav-direct svg').hover();
      await expectLabels('#nav-direct');
      await page.locator('#rail-shell').hover(blank);
      await expectLabels(null);
      await expect(page.locator('#home-label')).toHaveCSS(
        'transition-duration',
        '0s',
      );
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(page.locator('#home-label')).toHaveCSS(
        'transition-duration',
        '0.15s',
      );
      await page.setViewportSize({ width: 1279, height: 1400 });
      await expect(page.locator('#home-label')).toBeHidden();
      await expect(page.locator('#rail-shell')).toHaveCSS('width', '72px');
      await expect(directHost).toHaveCSS(
        '-webkit-text-fill-color',
        'rgb(23, 45, 67)',
      );
      await page.setViewportSize({ width: 1280, height: 1400 });
      await page.locator('#rail-shell').hover(blank);
      await expectLabels(null);
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('[data-cleanx-nav-control]')).toHaveCount(0);
      await expect(page.locator('#chat-label')).toHaveCSS('opacity', '1');
      await expect(directHost).toHaveCSS(
        '-webkit-text-fill-color',
        'rgb(23, 45, 67)',
      );
      await expect(page.locator('#nav-direct')).not.toHaveAttribute(
        'aria-label',
      );
      await setPreferences(app.settings, { enabled: true });
      await expectLabels(null);
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('[data-cleanx-nav-control]')).toHaveCount(0);
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await expect(page.locator('#chat-label')).toHaveCSS('opacity', '1');
      await expect(directHost).toHaveCSS(
        '-webkit-text-fill-color',
        'rgb(23, 45, 67)',
      );
    } finally {
      await app.close();
    }
  });

  test(`${layout}: account and More hide independently, collapse spacing, and restore native actions`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(layout);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      await addNavigationCases(page);
      await page.evaluate((variant) => {
        const more = document.querySelector('#nav-more')!;
        if (variant === 'classic') {
          more.setAttribute('data-testid', 'AppTabBar_More_Menu');
          more.querySelector('svg')!.removeAttribute('data-icon');
        }
        const wrapper = document.createElement('div');
        wrapper.id = 'more-space';
        wrapper.style.padding = '12px';
        more.before(wrapper);
        wrapper.append(more);
        document
          .querySelector('#post')!
          .insertAdjacentHTML(
            'beforeend',
            '<button id="post-more" aria-label="More"><svg data-icon="icon-more"></svg>Post menu</button><span class="x-avatar" id="post-avatar">A</span>',
          );
        document
          .querySelector('#rail-shell')!
          .insertAdjacentHTML(
            'beforeend',
            '<div role="menu"><button role="menuitem" id="menu-more"><svg data-icon="icon-more"></svg>More</button></div>',
          );
      }, layout);
      const original = await page.locator('#rail-position').innerHTML();
      await expect(page.locator('#account')).toBeVisible();
      await expect(page.locator('#nav-more')).toBeVisible();
      await setPreferences(app.settings, { hideAccountButton: true });
      await expect(page.locator('#account-space')).toBeHidden();
      await expect(page.locator('#nav-more')).toBeVisible();
      await expect(page.locator('#nav-profile')).toBeVisible();
      await setPreferences(app.settings, {
        hideAccountButton: false,
        hideMore: true,
      });
      await expect(page.locator('#account')).toBeVisible();
      await expect(page.locator('#more-space')).toBeHidden();
      for (const id of [
        'post-more',
        'post-avatar',
        'menu-more',
        'nav-profile',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await page
        .locator('#menu-more')
        .evaluate((button) => button.parentElement!.remove());
      for (const navigationLabels of ['default', 'never', 'hover', 'always']) {
        await setPreferences(app.settings, {
          hideAccountButton: true,
          minimalLayout: true,
          centerNavigation: true,
          navigationLabels,
        });
        await expect(page.locator('#account-space')).toBeHidden();
        await expect(page.locator('#more-space')).toBeHidden();
        await expect
          .poll(() =>
            page.locator('#rail-scroll').evaluate((element) => {
              const rect = element.getBoundingClientRect();
              return Math.abs((rect.top + rect.bottom) / 2 - innerHeight / 2);
            }),
          )
          .toBeLessThan(24);
      }
      await page.setViewportSize({ width: 1280, height: 300 });
      await expect
        .poll(() =>
          page
            .locator('#rail-shell')
            .evaluate((element) => element.scrollHeight - element.clientHeight),
        )
        .toBeLessThanOrEqual(1);
      await page.locator('nav a').last().focus();
      await expect(page.locator('nav a').last()).toBeInViewport();
      await page.setViewportSize({ width: 1920, height: 916 });
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#account-space')).toBeVisible();
      await expect(page.locator('#more-space')).toBeVisible();
      // Remove only the deliberately deleted menu from the saved fixture.
      expect(await page.locator('#rail-position').innerHTML()).toBe(
        original.replace(/<div role="menu">.*?<\/div>/, ''),
      );
      await page.locator('#account').click();
      await expect(
        page.getByRole('menuitem', { name: 'Log out' }),
      ).toBeVisible();
      await page.locator('#nav-more').click();
      await expect(
        page.getByRole('menuitem', { name: 'Settings and privacy' }),
      ).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#account')).toBeHidden();
      await expect(page.locator('#nav-more')).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#account')).toBeVisible();
      await expect(page.locator('#nav-more')).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${layout}: replaced controls are hidden without mistaking More for an account button`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(layout);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await addNavigationCases(page);
      await setPreferences(app.settings, {
        hideAccountButton: true,
        hideMore: true,
      });
      await expect(page.locator('#account')).toBeHidden();
      await expect(page.locator('#nav-more')).toBeHidden();
      await page.evaluate(() => {
        document.querySelector('#account-space')!.innerHTML =
          '<button id="account" data-slot="xds-menu-trigger"><span data-slot="xds-avatar">B</span>Bob</button>';
        document.querySelector('#nav-more')!.outerHTML =
          '<button id="nav-more" data-slot="xds-menu-trigger" aria-label="More"><svg data-icon="icon-more"></svg></button>';
      });
      await expect(page.locator('#account')).toBeHidden();
      await expect(page.locator('#nav-more')).toBeHidden();
      await page
        .locator('#account-space')
        .evaluate((element) => element.remove());
      await setPreferences(app.settings, { hideMore: false });
      await expect(page.locator('#nav-more')).toBeVisible();
      await setPreferences(app.settings, { hideMore: true });
      await expect(page.locator('#nav-more')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#nav-more')).toBeVisible();
    } finally {
      await app.close();
    }
  });
}

test('account and More switches have the requested order and sync across settings surfaces', async () => {
  const app = await launchCleanX();
  try {
    const names = ['Hide account button', 'Hide More'];
    const timeline = app.settings.getByRole('region', {
      name: 'Timeline',
      exact: true,
    });
    expect(
      await timeline
        .locator('.card')
        .first()
        .locator('.setting-label')
        .allTextContents(),
    ).toEqual([
      'Minimal layout',
      'Start on Following',
      'Hide trends',
      'Keep trends on Home',
    ]);
    expect(
      await app.settings
        .locator('.nav-options > .setting-row .setting-label')
        .allTextContents(),
    ).toEqual([
      'Hide the X logo',
      'Hide account button',
      'Hide More',
      'Center vertically',
      'Hide unread badges',
      'Hide floating Grok button',
    ]);
    await expect(
      app.settings.locator(
        '.nav-options > .setting-row:nth-child(3) + .label-mode',
      ),
    ).toHaveCount(1);
    for (const name of names) {
      const control = app.settings.getByRole('switch', { name, exact: true });
      await expect(control).not.toBeChecked();
      await control.check();
    }
    await expect(app.settings.locator('#master-description')).toHaveText(
      '2 customizations enabled',
    );
    await expect(app.settings.locator('#save-status')).toContainText('Saved');
    await app.settings.reload();
    const popup = await app.context.newPage();
    await popup.goto(`chrome-extension://${app.id}/popup.html`);
    for (const name of names) {
      await expect(
        app.settings.getByRole('switch', { name, exact: true }),
      ).toBeChecked();
      await expect(
        popup.getByRole('switch', { name, exact: true }),
      ).toBeChecked();
    }
    await popup
      .getByRole('switch', { name: 'Hide More', exact: true })
      .uncheck();
    await expect(
      app.settings.getByRole('switch', { name: 'Hide More', exact: true }),
    ).not.toBeChecked();
    await expect(app.settings.locator('#master-description')).toHaveText(
      '1 customization enabled',
    );
    await app.settings.locator('#enabled').uncheck();
    await expect(popup.locator('#master-description')).toHaveText(
      'Paused. Your choices are saved.',
    );
    await app.settings.getByRole('button', { name: 'Reset defaults' }).click();
    for (const name of names) {
      await expect(
        popup.getByRole('switch', { name, exact: true }),
      ).not.toBeChecked();
    }
    await expect(popup.locator('#master-description')).toHaveText(
      '0 customizations enabled',
    );
    expect(
      await app.settings.evaluate(() =>
        chrome.storage.local.get([
          'cleanx.hideAccountButton',
          'cleanx.hideMore',
        ]),
      ),
    ).toEqual({});
  } finally {
    await app.close();
  }
});
