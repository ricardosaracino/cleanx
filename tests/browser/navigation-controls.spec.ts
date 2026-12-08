import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import { addNavigationCases } from '../support/rollouts.ts';

for (const layout of ['classic', 'modern']) {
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
