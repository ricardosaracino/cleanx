import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import { addProfileToolbar } from '../support/profile.ts';

const details = `
  <span data-slot="xds-avatar" role="img" aria-label="Alice">A</span>
  <p class="keep-name">Alice</p><button class="keep-follow" data-testid="42-unfollow">Following</button>
  <div class="bio-row" style="padding:12px">
    <div><div data-testid="UserDescription" class="field-bio">A bio <a class="bio-link" href="/other/following">Profile link</a></div></div>
    <div class="translation-row" style="padding:10px"><button class="translate">Show translation</button><div data-testid="UserDescriptionTranslation" class="translated">Translated biography</div></div>
  </div>
  <div class="metadata-row">
    <span><span data-testid="UserProfessionalCategory" class="field-category">Software company</span></span>
    <span data-testid="UserLocation" class="field-location">Earth</span>
    <span data-testid="UserUrl" class="field-website"><a href="https://example.org">Website</a></span>
    <span class="keep-joined">Joined January 2020</span>
  </div>
  <div class="count-row" style="padding:12px"><span><a class="field-count" href="/alice/following/?preview=1">12 Following</a></span><span><a class="field-count" href="/alice/verified_followers?preview=1">256 Followers</a></span></div>
  <div class="mutual-row" style="padding:12px"><div><span class="x-avatar">B</span><a class="field-mutual" href="/alice/followers_you_follow/?preview=1">Followed by Bob</a></div></div>`;

async function addActions(page: Page, modern: boolean): Promise<void> {
  await page.evaluate((modern) => {
    document.querySelector('#profile')!.insertAdjacentHTML(
      'afterbegin',
      `
      <div id="profile-actions">
        <button id="native-message" ${modern ? 'aria-label="Message"' : 'data-testid="sendDMFromProfile" aria-label="Message Alice"'}><svg data-icon="icon-envelope" viewBox="0 0 24 24"><path d="M2 4h20v16H2z"/></svg></button>
        <button id="native-notifications" ${modern ? '' : 'data-testid="notifications"'} aria-label="Turn on notifications" aria-pressed="false"><svg data-icon="icon-bell" viewBox="0 0 24 24"><path d="M6 16h12L16 6H8z"/></svg></button>
      </div>`,
    );
    document.querySelector('#native-message')!.addEventListener('click', () => {
      const dialog = document.createElement('dialog');
      dialog.id = 'message-dialog';
      dialog.innerHTML = '<p>Message Alice</p><button>Close</button>';
      dialog
        .querySelector('button')!
        .addEventListener('click', () => dialog.remove());
      document.body.append(dialog);
      dialog.showModal();
    });
    document
      .querySelector('#native-notifications')!
      .addEventListener('click', (event) => {
        const button = event.currentTarget as HTMLButtonElement;
        const pressed = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(pressed));
        button.setAttribute(
          'aria-label',
          `Turn ${pressed ? 'off' : 'on'} notifications`,
        );
        button
          .querySelector('svg')!
          .setAttribute('data-icon', pressed ? 'icon-bell-check' : 'icon-bell');
      });
  }, modern);
}

for (const variant of ['classic', 'modern']) {
  test(`${variant}: every profile toggle applies independently to dynamic cards and restores fields`, async () => {
    const app = await launchCleanX();
    try {
      const markup =
        variant === 'modern'
          ? details
              .replace(
                'data-testid="UserDescription" class="field-bio"',
                'dir="auto" class="field-bio whitespace-pre-wrap"',
              )
              .replace(
                'data-testid="UserDescriptionTranslation"',
                'data-profile-bio-translation',
              )
              .replace(
                '<span data-testid="UserLocation" class="field-location">',
                '<span class="field-location"><svg data-icon="icon-location-pin"></svg>',
              )
              .replace(
                '<span data-testid="UserUrl" class="field-website">',
                '<span class="field-website"><svg data-icon="icon-link"></svg>',
              )
          : details;
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await page.locator('#profile').evaluate((el, markup) => {
        el.innerHTML = markup;
      }, markup);
      await page.evaluate((markup) => {
        document.body.insertAdjacentHTML(
          'beforeend',
          `
          <div data-testid="HoverCard" id="known-card">${markup}</div>
          <div data-slot="xds-popover-surface" id="generic-card">${markup}</div>
          <div role="dialog"><form id="editor">${markup}<textarea>Edit profile</textarea></form></div>
          <div data-slot="xds-popover-surface" id="unrelated"><span data-slot="xds-avatar">A</span><div data-testid="UserDescription">Not a profile</div><a href="https://example.org/alice/following">External link</a></div>`,
        );
        document
          .querySelector('#post')!
          .insertAdjacentHTML(
            'beforeend',
            `<div data-testid="HoverCard" id="post-lookalike">${markup}</div>`,
          );
      }, markup);
      const toggles = {
        hideBio: '.field-bio, .translate, .translated, .bio-row',
        hideProfessionalCategory: '.field-category',
        hideLocation: '.field-location',
        hideWebsite: '.field-website',
        hideFollowCount: '.field-count, .count-row',
        hideMutualFollowers: '.field-mutual, .mutual-row',
      };
      for (const [key, selector] of Object.entries(toggles)) {
        await setPreferences(app.settings, { [key]: true });
        for (const surface of ['#profile', '#known-card', '#generic-card']) {
          for (const field of await page
            .locator(surface)
            .locator(selector)
            .all()) {
            await expect(field).toBeHidden();
          }
          for (const [other, fields] of Object.entries(toggles)) {
            if (other !== key) {
              for (const field of await page
                .locator(surface)
                .locator(fields)
                .all()) {
                await expect(field).toBeVisible();
              }
            }
          }
          await expect(page.locator(`${surface} .keep-follow`)).toBeVisible();
          await expect(page.locator(`${surface} .keep-joined`)).toBeVisible();
        }
        for (const surface of ['#editor', '#post-lookalike']) {
          for (const field of await page
            .locator(surface)
            .locator(selector)
            .all()) {
            await expect(field).toBeVisible();
          }
        }
        await expect(
          page.locator('#unrelated [data-testid="UserDescription"]'),
        ).toBeVisible();
        await setPreferences(app.settings, { [key]: false });
      }
      const all = Object.fromEntries(
        Object.keys(toggles).map((key) => [key, true]),
      );
      await setPreferences(app.settings, all);
      await page.evaluate((markup) => {
        history.pushState({}, '', '/home');
        document.querySelector('#generic-card')!.outerHTML =
          `<div role="tooltip" id="generic-card">${markup}</div>`;
        document.querySelector('#generic-card .translate')!.textContent =
          'Show original';
      }, markup);
      for (const selector of Object.values(toggles)) {
        for (const field of await page
          .locator('#generic-card')
          .locator(selector)
          .all()) {
          await expect(field).toBeHidden();
        }
      }
      await expect(page.locator('#generic-card .keep-follow')).toBeVisible();
      await setPreferences(app.settings, { hideProfessionalCategory: false });
      await expect(page.locator('#generic-card .field-category')).toBeVisible();
      await expect(page.locator('#generic-card .field-bio')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#generic-card .bio-row')).toBeVisible();
      await expect(page.locator('#generic-card .count-row')).toBeVisible();
      await expect(page.locator('#generic-card .mutual-row')).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#generic-card .bio-row')).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#generic-card .bio-row')).toBeVisible();
      await expect(page.locator('#generic-card .count-row')).toBeVisible();
      // Ordinary website links can have the same words as a translation action.
      await page.evaluate(() => {
        history.pushState({}, '', '/alice');
        document.querySelector('#profile .translation-row')!.remove();
        document.querySelector('#profile .field-website a')!.textContent =
          'Show translation';
      });
      await setPreferences(app.settings, { hideBio: true });
      await expect(page.locator('#profile .field-bio')).toBeHidden();
      await expect(page.locator('#profile .field-website a')).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${variant}: header shortcuts follow native visibility, behavior, state and lifecycle`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await addProfileToolbar(page);
      await addActions(page, variant === 'modern');
      const follow = await page.locator('#profile-follow').elementHandle();
      const source = await page.locator('#native-message').elementHandle();
      const message = page.locator('[data-cleanx-profile-action="message"]');
      const bell = page.locator('[data-cleanx-profile-action="notifications"]');
      const group = page.locator('[data-cleanx-profile-actions]');
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(message).toBeVisible();
      await expect(bell).toBeVisible();
      await expect(page.locator('#native-message')).toBeVisible();
      await expect(page.locator('#native-notifications')).toBeVisible();
      await page.locator('#profile-follow').evaluate((el) => {
        (el as HTMLElement).style.opacity = '0';
      });
      await expect(group).toBeHidden();
      await page.locator('#profile-follow').evaluate((el) => {
        (el as HTMLElement).style.opacity = '1';
      });
      await expect(group).toBeVisible();
      await page.evaluate(() => scrollTo(0, 900));
      await expect(message).toBeInViewport();
      await expect(bell).toBeInViewport();
      await message.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#message-dialog')).toBeVisible();
      await page.locator('#message-dialog button').click();
      await bell.click();
      await expect(bell).toHaveAttribute('aria-pressed', 'true');
      await expect(bell).toHaveAccessibleName('Turn off notifications');
      await expect(bell.locator('svg')).toHaveAttribute(
        'data-icon',
        'icon-bell-check',
      );
      await page
        .locator('#native-notifications')
        .evaluate((el) => (el as HTMLElement).click());
      await expect(bell).toHaveAttribute('aria-pressed', 'false');
      await page.evaluate(() =>
        document.body.insertAdjacentHTML(
          'beforeend',
          '<div role="dialog" id="unrelated-dialog" style="position:fixed;top:300px;left:100px">Unrelated dialog</div>',
        ),
      );
      await expect(page.locator('#unrelated-dialog')).not.toHaveAttribute(
        'data-cleanx-profile-popup',
      );
      await expect(page.locator('#unrelated-dialog')).toHaveCSS(
        'translate',
        'none',
      );
      await page.locator('#unrelated-dialog').evaluate((el) => el.remove());
      await page
        .locator('#native-message')
        .evaluate((el) => el.setAttribute('disabled', ''));
      await expect(message).toBeDisabled();
      await page
        .locator('#native-message')
        .evaluate((el) => el.removeAttribute('disabled'));
      await expect(message).toBeEnabled();
      await page.locator('#profile-follow').click();
      await expect(page.locator('#profile-follow')).toHaveText('Following');
      expect(await follow!.evaluate((el) => el.isConnected)).toBe(true);
      expect(await source!.evaluate((el) => el.isConnected)).toBe(true);
      // Native content changes on the same nodes must update the shortcuts.
      await page
        .locator('#native-notifications svg path')
        .evaluate((el) => el.setAttribute('d', 'M4 4h16v16H4z'));
      await expect(bell.locator('path')).toHaveAttribute('d', 'M4 4h16v16H4z');
      await page.evaluate(() => history.pushState({}, '', '/alice/media'));
      await expect(message).toBeVisible();
      // Hide stale account shortcuts while the next profile is still loading.
      await page.evaluate(() => history.pushState({}, '', '/bob'));
      await expect(message).toHaveCount(0);
      await page.locator('#profile-actions').evaluate((el) => el.remove());
      await addActions(page, variant === 'modern');
      await expect(message).toHaveCount(1);
      await addProfileToolbar(page);
      await expect(message).toHaveCount(1);
      await page.locator('#profile-toolbar h2').evaluate((el) => {
        const title = document.createElement('div');
        title.textContent = el.textContent;
        title.style.flex = '1';
        el.replaceWith(title);
      });
      await expect(message).toHaveCount(1);
      // A native header action takes precedence over a shortcut.
      await page
        .locator('#profile-toolbar')
        .evaluate((el) =>
          el.insertAdjacentHTML(
            'beforeend',
            '<button aria-label="Message" id="native-header-message">Message</button>',
          ),
        );
      await expect(message).toHaveCount(0);
      await page
        .locator('#native-header-message')
        .evaluate((el) => el.remove());
      await expect(message).toHaveCount(1);
      await page.locator('#native-notifications').evaluate((el) => el.remove());
      await expect(bell).toHaveCount(0);
      await page.setViewportSize({ width: 800, height: 900 });
      await expect(group).toHaveCount(0);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await expect(message).toHaveCount(1);
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(group).toHaveCount(0);
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(message).toHaveCount(1);
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await expect(group).toHaveCount(0);
      await page.evaluate(() => history.pushState({}, '', '/bob'));
      await expect(message).toHaveCount(1);
      const writes = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        const records: MutationRecord[] = [];
        const observer = new MutationObserver((next) => records.push(...next));
        observer.observe(
          document.querySelector('[data-cleanx-profile-actions]')!,
          {
            subtree: true,
            attributes: true,
            childList: true,
            characterData: true,
          },
        );
        await new Promise((resolve) => setTimeout(resolve, 150));
        observer.disconnect();
        return records.length;
      });
      expect(writes).toBe(0);
      await setPreferences(app.settings, { enabled: false });
      await expect(group).toHaveCount(0);
      await expect(page.locator('#native-message')).toBeAttached();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });

  test(`${variant}: notification menus opened from a scrolled header remain usable`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await addProfileToolbar(page);
      await addActions(page, variant === 'modern');
      await page.locator('#native-notifications').evaluate((old) => {
        const button = old.cloneNode(true) as HTMLElement;
        old.replaceWith(button);
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-controls', 'notification-menu');
        button.addEventListener('click', () => {
          if (document.querySelector('#notification-menu')) {
            return;
          }
          const rect = button.getBoundingClientRect();
          const menu = document.createElement('div');
          menu.id = 'notification-menu';
          menu.setAttribute('role', 'menu');
          menu.style.cssText = `position:fixed;top:${rect.bottom}px;left:${rect.left}px;width:180px;background:white;z-index:100;transform:translateX(2px)`;
          menu.innerHTML =
            '<button role="menuitem">All posts</button><button role="menuitem">Off</button>';
          menu.querySelector('button')!.addEventListener('click', () => {
            button.setAttribute('aria-pressed', 'true');
            button.setAttribute('aria-expanded', 'false');
            menu.remove();
          });
          button.setAttribute('aria-expanded', 'true');
          document.body.append(menu);
        });
      });
      await setPreferences(app.settings, { minimalLayout: true });
      await page.evaluate(() => scrollTo(0, 900));
      const bell = page.locator('[data-cleanx-profile-action="notifications"]');
      await bell.click();
      const menu = page.locator('#notification-menu');
      await expect(menu).toBeInViewport();
      await expect(menu).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 2, 0)');
      await menu.getByRole('menuitem', { name: 'All posts' }).click();
      await expect(menu).toHaveCount(0);
      await expect(bell).toHaveAttribute('aria-pressed', 'true');
      await bell.click();
      await expect(menu).toBeInViewport();
      await page.setViewportSize({ width: 1200, height: 800 });
      await expect(menu).toBeInViewport();
      await setPreferences(app.settings, { enabled: false });
      await expect(menu).not.toHaveAttribute('data-cleanx-profile-popup');
      await expect(menu).toHaveCSS('translate', 'none');
    } finally {
      await app.close();
    }
  });
}

test('Professional category defaults off, persists and syncs between options and popup', async () => {
  const app = await launchCleanX();
  try {
    const category = app.settings.getByRole('switch', {
      name: 'Professional category',
      exact: true,
    });
    await expect(category).not.toBeChecked();
    await category.check();
    await expect(app.settings.locator('#save-status')).toContainText('Saved');
    await app.settings.reload();
    await expect(category).toBeChecked();
    const popup = await app.context.newPage();
    await popup.goto(`chrome-extension://${app.id}/popup.html`);
    const popupCategory = popup.getByRole('switch', {
      name: 'Professional category',
      exact: true,
    });
    await expect(popupCategory).toBeChecked();
    await popupCategory.uncheck();
    await expect(category).not.toBeChecked();
    await category.check();
    await expect(popupCategory).toBeChecked();
    await app.settings.getByRole('button', { name: 'Reset defaults' }).click();
    await expect(category).not.toBeChecked();
    await expect(popupCategory).not.toBeChecked();
  } finally {
    await app.close();
  }
});
