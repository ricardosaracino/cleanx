import { readFile } from 'node:fs/promises';

import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';

async function setPreferences(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(async (value) => {
    await chrome.storage.local.set(
      Object.fromEntries(
        Object.entries(value).map(([key, val]) => [`cleanx.${key}`, val]),
      ),
    );
  }, patch);
}

for (const layout of ['classic', 'modern']) {
  test(`${layout}: neutral install, profile cleanup, dynamic hover cards, and reversal`, async () => {
    const app = await launchCleanX();
    try {
      await app.context.route('https://x.com/**', (route) =>
        readFile(`tests/fixtures/${layout}.html`, 'utf8').then((body) =>
          route.fulfill({ contentType: 'text/html', body }),
        ),
      );
      const page = await app.context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('https://x.com/alice');
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      const native = await page.locator('#profile').innerHTML();
      await setPreferences(app.settings, {
        hideBio: true,
        hideLocation: true,
        hideWebsite: true,
        // An older installation may still have this retired preference saved.
        hideBirthdate: true,
        hideMutualFollowers: true,
        hideFollowCount: true,
      });
      for (const id of [
        'bio',
        'location',
        'website',
        'mutual',
        'follower-count',
      ]) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      for (const id of [
        'birthdate',
        'joined',
        'post-description',
        'post-link',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await page.evaluate((modern) => {
        const card = document.createElement('div');
        card.id = 'hover';
        card.className = 'hover-card';
        if (modern) {
          card.setAttribute('data-slot', 'xds-hover-card-content');
          card.innerHTML =
            '<div class="whitespace-pre-wrap" dir="auto" id="hover-bio">A hover bio</div><div><svg data-icon="icon-link"></svg><a id="hover-site" href="https://example.org">Website</a></div><a href="/alice/followers_you_follow">Mutuals</a>';
        } else {
          card.setAttribute('data-testid', 'HoverCard');
          card.innerHTML =
            '<div data-testid="UserDescription" id="hover-bio">A hover bio</div><a data-testid="UserUrl" id="hover-site" href="https://example.org">Website</a><a href="/alice/followers_you_follow">Mutuals</a>';
        }
        card.insertAdjacentHTML(
          'beforeend',
          '<div data-testid="UserBirthdate" id="hover-birthdate"><svg data-icon="icon-birthday"></svg>Born January 1</div>',
        );
        document.getElementById('hover-root')!.append(card);
      }, layout === 'modern');
      await expect(page.locator('#hover-bio')).toBeHidden();
      await expect(page.locator('#hover-site')).toBeHidden();
      await expect(page.locator('#hover-birthdate')).toBeVisible();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#bio')).toBeVisible();
      await expect(page.locator('#hover-bio')).toBeVisible();
      await expect(page.locator('#profile')).toHaveJSProperty(
        'innerHTML',
        native,
      );
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  });

  test(`${layout}: navigation, overflow menu, count controls, and other-extension compatibility`, async () => {
    const app = await launchCleanX();
    try {
      await app.context.route('https://x.com/**', async (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: await readFile(`tests/fixtures/${layout}.html`, 'utf8'),
        }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await page.addStyleTag({
        content: 'nav a[href="/jobs"]{display:none!important}',
      });
      await setPreferences(app.settings, {
        'hideNav.calls': true,
        'hideNav.creatorStudio': true,
        'hideNav.jobs': true,
        hideReplyCount: true,
        hideRepostCount: true,
        hideLikeCount: true,
        hideViewCount: true,
        hidePromoted: true,
        hideSuggestions: true,
        hideUnreadBadge: true,
        hidePostButton: true,
        hideGrokDrawer: true,
      });
      for (const id of ['calls', 'studio', 'views', 'ad', 'suggestion']) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      await expect(page.locator('#post')).toBeVisible();
      await expect(
        page.locator('#post [role=group] button').first(),
      ).toBeVisible();
      for (const span of await page
        .locator('#post [role=group] button span')
        .all()) {
        await expect(span).toBeHidden();
      }
      await page.evaluate(() => {
        const menu = document.createElement('div');
        menu.setAttribute('role', 'menu');
        menu.innerHTML =
          '<button role="menuitem">Creator Studio</button><button role="menuitem">Calls</button><button role="menuitem">Settings</button>';
        document.body.append(menu);
      });
      await expect(
        page.getByRole('menuitem', {
          name: 'Creator Studio',
          includeHidden: true,
        }),
      ).toBeHidden();
      await expect(
        page.getByRole('menuitem', { name: 'Settings' }),
      ).toBeVisible();
      // A second stylesheet arriving later must remain effective when CleanX is reset.
      await page.addStyleTag({ content: '#calls{display:none!important}' });
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#studio')).toBeVisible();
      await expect(page.locator('#calls')).toBeHidden();
      await expect(page.locator('nav a[href="/jobs"]')).toBeHidden();
      await expect(page.locator('#views')).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${layout}: Following respects manual switches and starts again on a new Home visit`, async () => {
    const app = await launchCleanX();
    try {
      await app.context.route('https://x.com/**', async (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: await readFile(`tests/fixtures/${layout}.html`, 'utf8'),
        }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, { followingDefault: true });
      await expect(
        page.getByRole('tab', { name: 'Following' }),
      ).toHaveAttribute('aria-selected', 'true');
      await page.getByRole('tab', { name: 'For you' }).click();
      await page.evaluate(() =>
        document.body.append(document.createElement('div')),
      );
      await expect(page.getByRole('tab', { name: 'For you' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await setPreferences(app.settings, { hideTimelineTabs: true });
      await expect(page.getByRole('tablist')).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await expect(page.locator('[role=tablist]')).toBeHidden();
      await expect(
        page.locator('[role=tab]').filter({ hasText: 'Following' }),
      ).toHaveAttribute('aria-selected', 'true');
    } finally {
      await app.close();
    }
  });

  test(`${layout}: width, layout, font, title, labels, and reset`, async () => {
    const app = await launchCleanX();
    try {
      await app.context.route('https://x.com/**', async (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: await readFile(`tests/fixtures/${layout}.html`, 'utf8'),
        }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, {
        timelineWidth: 750,
        minimalLayout: true,
        openSans: true,
        hideTitleNotifications: true,
        navigationLabels: 'never',
        hideTimelineBorders: true,
        hidePostBorders: true,
        hideSearch: true,
      });
      await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
        'width',
        '750px',
      );
      await expect(page.locator('form[role=search]')).toBeHidden();
      await expect(
        page.locator('[data-cleanx-nav-label]').first(),
      ).toBeHidden();
      await expect(page).toHaveTitle('Alice / X');
      await expect(page.locator('#bio')).toHaveCSS(
        'font-family',
        /Open Sans Variable/,
      );
      expect(
        await page.evaluate(async () => {
          await document.fonts.load('16px "Open Sans Variable"');
          return document.fonts.check('16px "Open Sans Variable"');
        }),
      ).toBe(true);
      await page.evaluate(() => {
        document.title = '(8) Notifications / X';
      });
      await expect(page).toHaveTitle('Notifications / X');
      await page.setViewportSize({ width: 800, height: 900 });
      await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
        'width',
        '600px',
      );
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page).toHaveTitle('(8) Notifications / X');
      await expect(page.locator('[data-cleanx-primary]')).toHaveCount(0);
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}

test('settings UI is accessible, persistent, and has no excluded features', async () => {
  const app = await launchCleanX();
  try {
    await expect(
      app.settings.getByRole('heading', { name: 'Profile', exact: true }),
    ).toBeVisible();
    await expect(
      app.settings.getByText(
        /Zen Writer|Photos tab|Inter font|Custom CSS|Typefully|Hide all counts|Engagement counts|Unstick the header|Birthdate/,
      ),
    ).toHaveCount(0);
    const timeline = app.settings.getByRole('region', {
      name: 'Timeline',
      exact: true,
    });
    await expect(
      timeline.locator('.card').last().locator('.setting-label').first(),
    ).toHaveText('View counts');
    expect(
      await timeline
        .locator('.card')
        .last()
        .locator('.setting-label')
        .allTextContents(),
    ).toEqual([
      'View counts',
      'Reply counts',
      'Repost counts',
      'Like counts',
      'Bookmark counts',
      'Promoted posts',
      'Follow suggestions',
      'Home timeline tabs',
      'Timeline borders',
      'Post borders',
    ]);
    await expect(app.settings.locator('details, #all-engagement')).toHaveCount(
      0,
    );
    await setPreferences(app.settings, {
      hideStickyHeader: true,
      hideBirthdate: true,
    });
    await expect(app.settings.locator('#master-description')).toHaveText(
      '0 customizations enabled',
    );
    const slider = app.settings.getByRole('slider', { name: 'Timeline width' });
    await expect(slider).toHaveAttribute('min', '600');
    await expect(slider).toHaveAttribute('max', '1000');
    await expect(slider).toHaveAttribute('step', '50');
    await expect(app.settings.locator('#width-help')).toHaveText(
      '600 px1000 px',
    );
    await slider.press('Home');
    for (const width of [600, 650, 700, 750, 800, 850, 900, 950, 1000]) {
      if (width !== 600) {
        await slider.press('ArrowRight');
      }
      await expect(slider).toHaveValue(String(width));
      await expect(app.settings.locator('#width-value')).toHaveText(
        `${width}px`,
      );
      await expect
        .poll(() =>
          app.settings.evaluate(
            async () =>
              (await chrome.storage.local.get('cleanx.timelineWidth'))[
                'cleanx.timelineWidth'
              ],
          ),
        )
        .toBe(width);
    }
    const profile = app.settings.getByRole('region', {
      name: 'Profile',
      exact: true,
    });
    await expect(
      profile.getByRole('switch', {
        name: 'Followers and following',
        exact: true,
      }),
    ).toBeVisible();
    await app.settings
      .getByRole('switch', { name: 'Reply counts', exact: true })
      .check();
    await app.settings
      .getByRole('switch', { name: 'Hide Grok AI summaries', exact: true })
      .check();
    for (const name of [
      'View counts',
      'Repost counts',
      'Like counts',
      'Bookmark counts',
      'Followers and following',
    ]) {
      await expect(
        app.settings.getByRole('switch', { name, exact: true }),
      ).not.toBeChecked();
    }
    await app.settings
      .getByRole('switch', { name: 'Bookmark counts', exact: true })
      .check();
    await app.settings
      .getByRole('switch', { name: 'Bio', exact: true })
      .check();
    await app.settings
      .getByRole('button', { name: 'Hide Calls', exact: true })
      .click();
    await expect(app.settings.locator('#save-status')).toContainText('Saved');
    await app.settings.reload();
    await expect(slider).toHaveValue('1000');
    await expect(
      app.settings.getByRole('switch', { name: 'Reply counts', exact: true }),
    ).toBeChecked();
    await expect(
      app.settings.getByRole('switch', {
        name: 'Bookmark counts',
        exact: true,
      }),
    ).toBeChecked();
    await expect(
      app.settings.getByRole('switch', {
        name: 'Hide Grok AI summaries',
        exact: true,
      }),
    ).toBeChecked();
    await expect(
      app.settings.getByRole('switch', { name: 'Bio', exact: true }),
    ).toBeChecked();
    await expect(
      app.settings.getByRole('button', { name: 'Hide Calls', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    const popup = await app.context.newPage();
    await popup.setViewportSize({ width: 500, height: 590 });
    await popup.goto(`chrome-extension://${app.id}/popup.html`);
    await expect(popup.locator('body')).toHaveCSS('width', '500px');
    await expect(popup.locator('body')).toHaveCSS('max-height', '590px');
    const bookmark = popup.getByRole('switch', {
      name: 'Bookmark counts',
      exact: true,
    });
    await expect(bookmark).toBeChecked();
    await expect(
      popup.locator(
        '.setting-row:has(#hideLikeCount) + .setting-row .setting-label',
      ),
    ).toHaveText('Bookmark counts');
    await bookmark.uncheck();
    await expect(
      app.settings.getByRole('switch', {
        name: 'Bookmark counts',
        exact: true,
      }),
    ).not.toBeChecked();
    await app.settings
      .getByRole('switch', { name: 'Bookmark counts', exact: true })
      .check();
    await expect(bookmark).toBeChecked();
    await expect(
      popup.getByRole('slider', { name: 'Timeline width' }),
    ).toHaveValue('1000');
    await popup
      .getByRole('button', { name: 'Restore default timeline width' })
      .click();
    await expect(app.settings.locator('#width-value')).toHaveText('Default');
    await expect(
      popup.getByRole('switch', {
        name: 'Hide Grok AI summaries',
        exact: true,
      }),
    ).toBeChecked();
    await expect(
      popup.getByRole('switch', { name: 'Bio', exact: true }),
    ).toBeChecked();
    await popup.getByRole('switch', { name: 'Location', exact: true }).check();
    await expect(
      app.settings.getByRole('switch', { name: 'Location', exact: true }),
    ).toBeChecked();
    for (const [surface, width] of [
      [app.settings, 320],
      [popup, 500],
    ] as const) {
      await surface.setViewportSize({ width, height: 590 });
      expect(
        await surface.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await app.settings.setViewportSize({ width: 1280, height: 800 });
    const audit = await new AxeBuilder({ page: app.settings })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
    await popup.screenshot({ path: 'test-results/popup.png' });
    await app.settings.getByRole('button', { name: 'Reset defaults' }).click();
    await expect(bookmark).not.toBeChecked();
    await expect(
      app.settings.getByRole('switch', {
        name: 'Bookmark counts',
        exact: true,
      }),
    ).not.toBeChecked();
    expect(
      await app.settings.evaluate(() =>
        chrome.storage.local.get('cleanx.hideBookmarkCount'),
      ),
    ).toEqual({});
  } finally {
    await app.close();
  }
});

test('virtualized ads collapse while ordinary video tracking wrappers remain visible', async () => {
  const app = await launchCleanX();
  try {
    const html = await readFile('tests/fixtures/modern.html', 'utf8');
    await app.context.route('https://x.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/home');
    await page.evaluate(() => {
      document
        .querySelector('main')!
        .insertAdjacentHTML(
          'beforeend',
          '<ol><li data-index="1" id="virtual-ad"><article><div><a href="https://example.org">Advertiser</a><button data-slot="xds-menu-trigger">Ad menu</button></div><p>Promoted content</p></article></li><li data-index="2" id="ordinary-video"><article><p>Ordinary post</p><div data-testid="placementTracking"><video aria-label="An ordinary video"></video></div></article></li></ol><div data-slot="xds-dock-window" data-closed id="grok-window"><button data-slot="xds-dock-launcher"><svg data-icon="icon-logo-grok"></svg>Grok</button></div>',
        );
    });
    await setPreferences(app.settings, {
      hidePromoted: true,
      hideGrokDrawer: true,
    });
    await expect(page.locator('#virtual-ad')).toHaveCSS('height', '1px');
    await expect(page.locator('#virtual-ad')).toBeHidden();
    await expect(page.locator('#ordinary-video')).toBeVisible();
    await expect(page.locator('#grok-window')).toBeHidden();
    await page.evaluate(() => {
      document.querySelector('#grok-window')!.removeAttribute('data-closed');
      document
        .querySelector('#grok-window')!
        .setAttribute('data-state', 'open');
    });
    await expect(page.locator('#grok-window')).toBeVisible();
    await setPreferences(app.settings, { hidePromoted: false });
    await expect(page.locator('#virtual-ad')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('minimal layout includes Search and restores native chat and settings layouts', async () => {
  const app = await launchCleanX();
  try {
    await app.context.route('https://x.com/**', async (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: await readFile('tests/fixtures/modern.html', 'utf8'),
      }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/home');
    await setPreferences(app.settings, {
      minimalLayout: true,
      timelineWidth: 800,
    });
    await expect(page.locator('[data-cleanx-layout]')).toHaveCount(1);
    for (const path of ['/i/chat', '/settings/display']) {
      await page.evaluate(
        (pathname) => history.pushState({}, '', pathname),
        path,
      );
      await expect(page.locator('[data-cleanx-layout]')).toHaveCount(0);
      await expect(page.locator('[data-cleanx-primary]')).toHaveCount(0);
      await expect(page.locator('[data-cleanx-sidebar]')).toHaveCount(0);
      await expect(
        page.locator('[data-cleanx-nav-fixed], [data-cleanx-compose]'),
      ).toHaveCount(0);
    }
    await page.evaluate(() => history.pushState({}, '', '/search'));
    await expect(page.locator('[data-cleanx-layout]')).toHaveCount(1);
    await expect(page.locator('[data-cleanx-primary]')).toHaveCount(1);
    await expect(page.locator('[data-cleanx-sidebar]')).toHaveCSS(
      'display',
      'none',
    );
    await expect(page.locator('[data-cleanx-compose]')).toHaveCSS(
      'position',
      'fixed',
    );
  } finally {
    await app.close();
  }
});

test('generic profile popovers are recognized without modifying editing dialogs', async () => {
  const app = await launchCleanX();
  try {
    await app.context.route('https://x.com/**', async (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: await readFile('tests/fixtures/modern.html', 'utf8'),
      }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/home');
    await setPreferences(app.settings, { hideBio: true, hideWebsite: true });
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div data-slot="xds-popover-surface" id="generic-card"><div class="x-avatar">Avatar</div><div dir="auto" class="whitespace-pre-wrap">Generic hover bio</div><a href="/alice/following">Following</a></div><div role="dialog" id="editor"><form><div class="x-avatar">Avatar</div><div dir="auto" class="whitespace-pre-wrap">Edit your profile</div><label>Bio <textarea>My bio</textarea></label><a href="/alice/following">Following</a></form></div>',
      );
    });
    await expect(
      page.locator('#generic-card .whitespace-pre-wrap'),
    ).toBeHidden();
    await expect(page.locator('#editor .whitespace-pre-wrap')).toBeVisible();
    await expect(page.locator('#editor textarea')).toHaveValue('My bio');
    // Home page content that merely resembles a full profile must stay visible.
    await expect(page.locator('#bio')).toBeVisible();
  } finally {
    await app.close();
  }
});
