import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import {
  addProfileConnections,
  addProfileToolbar,
} from '../support/profile.ts';

test('native profile toolbar without a heading stays sticky with retired preferences', async () => {
  const app = await launchCleanX();
  try {
    const html = await layoutFixture('modern');
    await app.context.route('https://x.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await app.context.newPage();
    await page.goto('https://x.com/alice');
    await addProfileToolbar(page);
    await page.evaluate(() => {
      const old = document.querySelector('#profile-toolbar')!;
      const toolbar = document.createElement('div');
      for (const name of old.getAttributeNames()) {
        if (name !== 'data-page-header') {
          toolbar.setAttribute(name, old.getAttribute(name)!);
        }
      }
      toolbar.append(...old.childNodes);
      old.replaceWith(toolbar);
      const title = document.createElement('div');
      title.style.flex = '1';
      title.innerHTML = '<span>Alice</span><div>100 posts</div>';
      toolbar.querySelector('h2')!.replaceWith(title);
      toolbar.querySelector('#profile-follow')!.removeAttribute('data-testid');
    });
    await setPreferences(app.settings, {
      minimalLayout: true,
      hideStickyHeader: true,
    });
    await expect(page.locator('#profile-toolbar')).toHaveCSS(
      'position',
      'sticky',
    );
    await expect(page.locator('#profile-search')).toBeHidden();
    await page.evaluate(() => scrollTo(0, 900));
    await expect
      .poll(() =>
        page
          .locator('#profile-toolbar')
          .evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
      )
      .toBeLessThanOrEqual(1);
    await page.locator('#profile-follow').click();
    await expect(page.locator('#profile-follow')).toHaveText('Following');
  } finally {
    await app.close();
  }
});

for (const variant of ['classic', 'modern']) {
  test(`${variant}: layout overflow preserves native sticky headers and vertical scrollers`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await addProfileToolbar(page);
      await page.locator('#profile').evaluate((el) => el.remove());
      // Exercise the clipping regression separately from the native baseline.
      // overflow-x:hidden creates a non-scrolling ancestor that traps sticky.
      await page
        .locator('main')
        .evaluate((el) => (el.style.overflowX = 'hidden'));
      await setPreferences(app.settings, {
        minimalLayout: true,
      });
      await expect(page.locator('#profile-search')).toBeHidden();
      await page.evaluate(() => scrollTo(0, 900));
      await expect
        .poll(() =>
          page
            .locator('#profile-toolbar')
            .evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
        )
        .toBeLessThanOrEqual(1);
      await page.locator('#profile-follow').click();
      await expect(page.locator('#profile-follow')).toHaveText('Following');
      const scrollState = await page.evaluate(async () => {
        scrollTo(0, 0);
        const main = document.querySelector('main')!;
        main.style.height = '600px';
        main.style.overflowY = 'auto';
        main.scrollTop = 700;
        document.body.insertAdjacentHTML(
          'beforeend',
          '<div role="dialog"><main class="max-w-(--x-main-column-width)" id="dialog-main" style="width:240px;max-width:240px;height:120px;overflow:auto"><header data-page-header id="dialog-header">Dialog title</header><div style="height:800px">Scrollable dialog</div><aside id="dialog-sidebar" data-testid="sidebarColumn">Dialog details</aside></main></div>',
        );
        const dialog = document.querySelector('#dialog-main')!;
        dialog.scrollTop = 80;
        await new Promise(requestAnimationFrame);
        return {
          overflow: getComputedStyle(main).overflowY,
          scroll: main.scrollTop,
          headerOffset:
            document.querySelector('#profile-toolbar')!.getBoundingClientRect()
              .top - main.getBoundingClientRect().top,
          dialogScroll: dialog.scrollTop,
          dialogWidth: dialog.getBoundingClientRect().width,
        };
      });
      expect(scrollState.overflow).toBe('auto');
      expect(scrollState.scroll).toBe(700);
      expect(Math.abs(scrollState.headerOffset)).toBeLessThanOrEqual(1);
      expect(scrollState.dialogScroll).toBe(80);
      expect(scrollState.dialogWidth).toBe(240);
      await expect(page.locator('#dialog-header')).toHaveCSS(
        'position',
        'static',
      );
      await expect(page.locator('#dialog-sidebar')).toBeVisible();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('main').first()).toHaveCSS(
        'overflow-x',
        'hidden',
      );
      await expect(page.locator('main').first()).toHaveCSS(
        'overflow-y',
        'auto',
      );
      await expect(page.locator('#profile-search')).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${variant}: native Follow stays sticky without shortcuts and profile Search stays scoped`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await addProfileToolbar(page);
      // The fixture's native header must already stick with CleanX inactive.
      await page.evaluate(() => scrollTo(0, 900));
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await expect(page.locator('#profile-search')).toBeVisible();
      await page.evaluate(() => {
        scrollTo(0, 0);
        document
          .querySelector('#profile')!
          .insertAdjacentHTML(
            'afterbegin',
            '<div id="native-profile-actions"><button data-testid="sendDMFromProfile" aria-label="Message">Message</button><button data-testid="notifications" aria-label="Turn on notifications">Notifications</button><button aria-label="Search" id="body-search">Search</button></div>',
          );
        document
          .querySelectorAll('#native-profile-actions button')
          .forEach((button) => {
            button.addEventListener('click', () =>
              button.setAttribute('data-clicked', 'true'),
            );
          });
      });
      const original = await page.locator('#profile-toolbar').innerHTML();
      const follow = await page.locator('#profile-follow').elementHandle();
      await setPreferences(app.settings, {
        minimalLayout: true,
        // Retired preferences must not override X's native positioning.
        hideStickyHeader: true,
        timelineWidth: 800,
      });
      await expect(page.locator('#profile-search')).toBeHidden();
      await expect(page.locator('#profile-summary')).toBeVisible();
      await expect(page.locator('form[role=search]')).toBeVisible();
      await expect(page.locator('#body-search')).toBeVisible();
      await expect(page.locator('#profile-toolbar')).toHaveJSProperty(
        'innerHTML',
        original,
      );
      await expect(
        page.locator(
          '[data-cleanx-profile-actions], [data-cleanx-profile-action], [data-cleanx-profile-popup]',
        ),
      ).toHaveCount(0);
      for (const id of ['sendDMFromProfile', 'notifications']) {
        const action = page.getByTestId(id);
        await action.click();
        await expect(action).toHaveAttribute('data-clicked', 'true');
        await expect(action.locator('..')).toHaveAttribute(
          'id',
          'native-profile-actions',
        );
      }
      await page.evaluate(() => scrollTo(0, 900));
      await expect
        .poll(() =>
          page
            .locator('#profile-toolbar')
            .evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
        )
        .toBeLessThanOrEqual(1);
      await expect(page.locator('#profile-back')).toBeInViewport();
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await expect(page.locator('#profile-toolbar h2')).toBeInViewport();
      await expect(page.locator('#profile-toolbar')).toHaveCSS(
        'width',
        '798px',
      );
      await page.locator('#profile-follow').click();
      await expect(page.locator('#profile-follow')).toHaveText('Following');
      expect(await follow!.evaluate((el) => el.isConnected)).toBe(true);
      await page.locator('#profile-follow').click();
      await page.evaluate(() => {
        document.querySelector('#profile-follow')!.textContent = 'Requested';
        history.pushState({}, '', '/alice/media');
      });
      await expect(page.locator('#profile-follow')).toHaveText('Requested');
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await setPreferences(app.settings, { minimalLayout: false });
      await expect(page.locator('#profile-search')).toBeVisible();
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(page.locator('#profile-toolbar')).toBeInViewport();
      await page.setViewportSize({ width: 800, height: 916 });
      await expect(page.locator('#profile-search')).toBeVisible();
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await page.setViewportSize({ width: 1920, height: 916 });
      await expect(page.locator('#profile-search')).toBeHidden();
      // Replacement headers pick up Search hiding directly through CSS.
      await addProfileToolbar(page);
      await expect(page.locator('#profile-search')).toBeHidden();
      await page.locator('#profile-back').click();
      await expect(page).toHaveURL('https://x.com/alice');
      await page.locator('#profile-back').click();
      await expect(page).toHaveURL('https://x.com/home');
      await expect(page.locator('#profile-search')).toBeVisible();
      await expect(page.locator('#profile-toolbar')).toHaveCSS(
        'position',
        'sticky',
      );
      await page.evaluate(() => history.pushState({}, '', '/alice/followers'));
      await expect(page.locator('#profile-search')).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await expect(page.locator('#profile-search')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#profile-toolbar')).toHaveJSProperty(
        'innerHTML',
        original,
      );
      await page.evaluate(() => scrollTo(0, 900));
      await expect(page.locator('#profile-follow')).toBeInViewport();
      await expect(page.locator('#profile-search')).toBeVisible();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });

  test(`${variant}: profile connection sections collapse completely and restore independently`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await addProfileConnections(page);
      const initialHeight = await page
        .locator('#profile')
        .evaluate((el) => el.getBoundingClientRect().height);
      await setPreferences(app.settings, { hideMutualFollowers: true });
      await expect(page.locator('#mutual-frame')).toBeHidden();
      await expect(page.locator('#mutual-avatar')).toBeHidden();
      await expect(page.locator('#following-link')).toBeVisible();
      await expect
        .poll(() =>
          page
            .locator('#profile')
            .evaluate((el) => el.getBoundingClientRect().height),
        )
        .toBeLessThan(initialHeight - 60);
      await setPreferences(app.settings, { hideFollowCount: true });
      for (const id of ['following-link', 'followers-link']) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      for (const id of [
        'affiliates',
        'joined',
        'bio-following',
        'post-following',
        'lookalike-profile',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await setPreferences(app.settings, { hideAffiliates: true });
      await expect(page.locator('#connections')).toBeHidden();
      expect(
        await page
          .locator('#connections')
          .evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(0);
      await setPreferences(app.settings, { hideAffiliates: false });
      await expect(page.locator('#count-row')).toBeVisible();
      await expect(page.locator('#affiliates')).toBeVisible();
      await expect(page.locator('#following-link')).toBeHidden();
      await expect(page.locator('#mutual-frame')).toBeHidden();
      await page.locator('#affiliates').evaluate((el) => el.remove());
      await expect(page.locator('#connections')).toBeHidden();
      expect(
        await page
          .locator('#connections')
          .evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(0);
      await page.evaluate(() =>
        document.body.insertAdjacentHTML(
          'beforeend',
          `
        <div data-testid="HoverCard" id="connections-hover"><p>Bob</p><div class="hover-counts" style="min-height:40px"><a href="/bob/following">2 Following</a><a href="/bob/followers">3 Followers</a></div><div class="hover-mutual" style="padding:20px"><div><span class="x-avatar">B</span><a href="/bob/followers_you_follow">Followed by Alice</a></div></div></div>
        <div role="dialog"><form><a href="/alice/following" id="editor-following">Edit profile field</a></form></div>`,
        ),
      );
      await expect(
        page.locator('#connections-hover .hover-counts'),
      ).toBeHidden();
      await expect(
        page.locator('#connections-hover .hover-mutual'),
      ).toBeHidden();
      await expect(page.locator('#connections-hover p')).toBeVisible();
      await expect(page.locator('#editor-following')).toBeVisible();
      await setPreferences(app.settings, { hideFollowCount: false });
      await expect(page.locator('#connections')).toBeVisible();
      await expect(page.locator('#following-link')).toBeVisible();
      await expect(
        page.locator('#connections-hover .hover-counts'),
      ).toBeVisible();
      await expect(page.locator('#mutual-frame')).toBeHidden();
      await setPreferences(app.settings, {
        hideMutualFollowers: false,
        hideFollowCount: true,
      });
      await expect(page.locator('#mutual-frame')).toBeVisible();
      await expect(page.locator('#mutual-avatar')).toBeVisible();
      await expect(page.locator('#count-row')).toBeHidden();
      await page.locator('#count-row').evaluate((el) => {
        el.innerHTML =
          '<a href="/alice/followers/" id="new-followers">12 Followers</a>';
      });
      await expect(page.locator('#new-followers')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#count-row')).toBeVisible();
      await expect(page.locator('#new-followers')).toBeVisible();
      await expect(
        page.locator('#connections-hover .hover-mutual'),
      ).toBeVisible();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });

  test(`${variant}: Grok summaries hide across content and menus independently of dock and navigation`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await addProfileToolbar(page);
      await page.evaluate(() => {
        document.querySelector('#post')!.insertAdjacentHTML(
          'beforeend',
          `
          <button aria-label="Grok actions" id="post-summary"><svg data-icon="icon-grok"></svg></button>
          <button id="old-summary"><svg><path d="M12.745 20.54"></path></svg></button>
          <p id="summary-text">Ask Grok to summarize this profile</p>
          <a href="https://grok.com" id="grok-link">An ordinary link to Grok</a>`,
        );
        document
          .querySelector('nav')!
          .insertAdjacentHTML(
            'beforeend',
            '<a href="/i/grok" id="grok-nav"><svg data-icon="icon-logo-grok"></svg>Grok</a>',
          );
        document.body.insertAdjacentHTML(
          'beforeend',
          `
          <div role="menu"><div role="menuitem" id="menu-summary"><button aria-label="Summarize with Grok">Summary</button></div><button role="menuitem" id="menu-share">Share</button></div>
          <div data-slot="xds-dock-window" data-state="open" id="open-conversation"><textarea aria-label="Grok message"></textarea><button aria-label="Ask Grok" id="conversation-send"><svg data-icon="icon-logo-grok"></svg></button></div>
          <button aria-label="Profile summary" id="outside-content">Unrecognized surface</button>`,
        );
      });
      const summaryIds = [
        'profile-summary',
        'post-summary',
        'old-summary',
        'menu-summary',
      ];
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(page.locator('#profile-summary')).toBeVisible();
      await expect(page.locator('#profile-search')).toBeHidden();
      await setPreferences(app.settings, {
        minimalLayout: false,
        hideGrokSummaries: true,
      });
      for (const id of summaryIds) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      for (const id of [
        'profile-search',
        'grok-nav',
        'summary-text',
        'grok-link',
        'menu-share',
        'conversation-send',
        'outside-content',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await expect(
        page.locator('[data-testid="GrokDrawer"], #grok-dock'),
      ).toBeVisible();
      await page.evaluate(() => {
        history.pushState({}, '', '/alice/status/123');
        document.querySelector('#post-summary')!.outerHTML =
          '<button aria-label="Explain this post" id="post-summary">Explain</button>';
      });
      await expect(page.locator('#post-summary')).toBeHidden();
      await setPreferences(app.settings, {
        hideGrokSummaries: false,
        hideGrokDrawer: true,
      });
      for (const id of summaryIds) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await expect(
        page.locator('[data-testid="GrokDrawer"], #grok-dock'),
      ).toBeHidden();
      await expect(page.locator('#open-conversation')).toBeVisible();
      await setPreferences(app.settings, { hideGrokSummaries: true });
      await page.evaluate(() => history.pushState({}, '', '/i/grok'));
      await expect(page.locator('#post-summary')).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await expect(page.locator('#post-summary')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      for (const id of summaryIds) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
    } finally {
      await app.close();
    }
  });
}
