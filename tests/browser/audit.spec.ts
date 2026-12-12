import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

// Native icon-only signup link supplied in the reported Premium navigation failure.
const premiumSignup = `<a href="/i/premium_sign_up" aria-label="Premium" role="link" class="css-g5y9jx r-6koalj r-eqz5dr r-16y2uox r-cnw61z r-13qz1uu r-1awozwy r-1ny4l3l r-1loqt21" data-testid="premium-signup-tab"><div class="css-g5y9jx r-sdzlij r-dnmrzs r-1awozwy r-18u37iz r-1777fci r-xyw6el r-o7ynqc r-6416eg"><div class="css-g5y9jx"><svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1nao33i r-lwhw9o r-cnnz9e"><g><path d="M8.52 3.59c.8-1.1 2.04-1.84 3.48-1.84s2.68.74 3.49 1.84c1.34-.21 2.74.14 3.76 1.16s1.37 2.42 1.16 3.77c1.1.8 1.84 2.04 1.84 3.48s-.74 2.68-1.84 3.48c.21 1.34-.14 2.75-1.16 3.77s-2.42 1.37-3.76 1.16c-.8 1.1-2.05 1.84-3.49 1.84s-2.68-.74-3.48-1.84c-1.34.21-2.75-.14-3.77-1.16-1.01-1.02-1.37-2.42-1.16-3.77-1.09-.8-1.84-2.04-1.84-3.48s.75-2.68 1.84-3.48c-.21-1.35.14-2.75 1.16-3.77s2.43-1.37 3.77-1.16zm3.48.16c-.85 0-1.66.53-2.12 1.43l-.38.77-.82-.27c-.96-.32-1.91-.12-2.51.49-.6.6-.8 1.54-.49 2.51l.27.81-.77.39c-.9.46-1.43 1.27-1.43 2.12s.53 1.66 1.43 2.12l.77.39-.27.81c-.31.97-.11 1.91.49 2.51.6.61 1.55.81 2.51.49l.82-.27.38.77c.46.9 1.27 1.43 2.12 1.43s1.66-.53 2.12-1.43l.39-.77.82.27c.96.32 1.9.12 2.51-.49.6-.6.8-1.55.48-2.51l-.26-.81.76-.39c.91-.46 1.43-1.27 1.43-2.12s-.52-1.66-1.43-2.12l-.77-.39.27-.81c.32-.97.12-1.91-.48-2.51-.61-.61-1.55-.81-2.51-.49l-.82.27-.39-.77c-.46-.9-1.27-1.43-2.12-1.43zm4.74 5.68l-6.2 6.77-3.74-3.74 1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36z"></path></g></svg></div></div></a>`;

async function withFixture(
  variant: string,
  path: string,
  run: (page: Page, settings: Page) => Promise<void>,
): Promise<void> {
  const app = await launchCleanX();
  try {
    const html = await layoutFixture(variant);
    await app.context.route('https://x.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await app.context.newPage();
    await page.goto(`https://x.com${path}`);
    await run(page, app.settings);
  } finally {
    await app.close();
  }
}

async function replaceNative(page: Page, selector: string): Promise<void> {
  await page.locator(selector).evaluate((original) => {
    const replacement = original.cloneNode(true) as Element;
    for (const element of [replacement, ...replacement.querySelectorAll('*')]) {
      for (const name of element.getAttributeNames()) {
        if (name.startsWith('data-cleanx-')) {
          element.removeAttribute(name);
        }
      }
    }
    original.replaceWith(replacement);
  });
}

for (const variant of ['classic', 'modern']) {
  test(`${variant}: ad headers collapse on first layout and ordinary post menus keep their size`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await setPreferences(settings, { hidePromoted: true });
      await expect(page.locator('#ad')).toBeHidden();
      const heights = await page
        .locator('#timeline-cap')
        .evaluate((timeline) => {
          const menu =
            '<div><a href="/bob">Bob</a><button data-slot="xds-menu-trigger">More</button></div>';
          timeline.insertAdjacentHTML(
            'beforeend',
            `<ol id="measured">
          <li data-index="1" style="border-block:3px solid;padding-block:8px"><article>${menu}<p>Promoted</p></article></li>
          <li data-index="2"><article><div data-testid="tweetText">${menu}</div></article></li>
          <li data-index="3"><article><a href="/alice/status/12"><time>Dec 9</time></a>${menu}</article></li>
          <li data-index="4"><article><blockquote>${menu}</blockquote></article></li>
        </ol>`,
          );
          return [...timeline.querySelectorAll('#measured li')].map(
            (row) => row.getBoundingClientRect().height,
          );
        });
      expect(heights[0]).toBe(1);
      for (const height of heights.slice(1)) {
        expect(height).toBeGreaterThan(1);
      }
      const rows = page.locator('#measured li');
      await expect(rows.first()).toHaveAttribute('data-cleanx-collapsed-ad');
      await expect(
        page.locator('#measured [data-cleanx-collapsed-ad]'),
      ).toHaveCount(1);
      await rows.first().evaluate((row) => {
        const body = document.createElement('div');
        body.setAttribute('data-testid', 'tweetText');
        body.append(row.querySelector('article > div')!);
        row.querySelector('article')!.replaceChildren(body);
        body.querySelector('button')!.onclick = (event) => {
          (event.currentTarget as HTMLElement).textContent = 'Opened';
        };
      });
      await expect(rows.first()).toBeVisible();
      const nativeMenu = rows.first().getByRole('button', { name: 'More' });
      await nativeMenu.click();
      await expect(rows.first().getByText('Opened')).toBeVisible();
      await rows
        .first()
        .locator('[data-testid="tweetText"]')
        .evaluate((body) => body.removeAttribute('data-testid'));
      await expect(rows.first()).toHaveCSS('height', '1px');
      await setPreferences(settings, { hidePromoted: false });
      await expect(rows.first()).toBeVisible();
    });
  });

  test(`${variant}: rail and More menu settings preserve post and account menu actions`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.evaluate(() => {
        const nav = document.querySelector('nav')!;
        nav.insertAdjacentHTML(
          'beforeend',
          '<a id="nav-lists" href="/i/lists">Lists</a><button id="rail-more" aria-haspopup="menu" aria-controls="missing more-portal">More</button>',
        );
        document
          .querySelector('[data-rail-overflow]')
          ?.insertAdjacentHTML(
            'beforebegin',
            '<a id="direct-logo" href="/home" aria-label="X"><svg data-icon="icon-logo-x"></svg></a><a id="other-logo" href="/help"><svg data-icon="icon-logo-x"></svg>Help</a>',
          );
        document
          .querySelector('#post')!
          .insertAdjacentHTML(
            'beforeend',
            '<div role="menu"><a id="post-list" role="menuitem" href="/i/lists/1">View list</a><button id="post-person" role="menuitem"><svg data-icon="icon-person"></svg>About this account</button></div>',
          );
        document
          .querySelector('#account')!
          .setAttribute('aria-owns', 'account-portal');
        document.body.insertAdjacentHTML(
          'beforeend',
          `<div id="more-portal"><div role="menu"><div role="menuitem" id="more-list"><a href="/i/lists">Lists</a></div><button id="more-settings" role="menuitem">Settings</button></div></div>
          <div role="menu" id="account-portal"><a role="menuitem" id="account-list" href="/i/lists/3">View list</a></div>`,
        );
        document
          .querySelector('#post-list')!
          .addEventListener('click', (event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).textContent = 'Opened list';
          });
      });
      await setPreferences(settings, {
        'hideNav.lists': true,
        'hideNav.profile': true,
        hideLogo: true,
      });
      if (variant === 'modern') {
        await expect(page.locator('#direct-logo')).toBeHidden();
        await expect(page.locator('#other-logo')).toBeVisible();
      }
      for (const id of ['nav-lists', 'more-list']) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      for (const id of [
        'post-list',
        'post-person',
        'account-list',
        'rail-more',
        'more-settings',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await page.locator('#post-list').click();
      await expect(page.locator('#post-list')).toHaveText('Opened list');
      // A portal host can also contain the separate account menu.
      await page.evaluate(() =>
        document
          .querySelector('#more-portal')!
          .append(document.querySelector('#account-portal')!),
      );
      await expect(page.locator('#more-list')).toBeVisible();
      await expect(page.locator('#account-list')).toBeVisible();
      await page.evaluate(() =>
        document.body.append(document.querySelector('#account-portal')!),
      );
      await expect(page.locator('#more-list')).toBeHidden();
      await page
        .locator('#rail-more')
        .evaluate((trigger) => trigger.removeAttribute('aria-controls'));
      await expect(page.locator('#more-list')).toBeVisible();
      await page
        .locator('#more-portal > div')
        .evaluate((menu) => menu.setAttribute('aria-labelledby', 'rail-more'));
      await expect(page.locator('#more-list')).toBeHidden();
      await page.evaluate(() => {
        const menu = document.querySelector('#more-portal > div')!;
        menu.removeAttribute('aria-labelledby');
        document.querySelector('#rail-more')!.after(menu);
      });
      await expect(page.locator('#more-list')).toBeHidden();
      await setPreferences(settings, { enabled: false });
      for (const id of ['nav-lists', 'more-list', 'account-list']) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      if (variant === 'modern') {
        await expect(page.locator('#direct-logo')).toBeVisible();
      }
    });
  });

  test(`${variant}: Premium signup navigation hides independently and restores native links`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.evaluate((markup) => {
        const nav = document.querySelector('nav')!;
        nav.insertAdjacentHTML('beforeend', markup);
        const premium = nav.lastElementChild!;
        premium.id = 'nav-premium';
        premium.addEventListener('click', (event) => {
          event.preventDefault();
          premium.setAttribute('data-native-click', 'true');
        });
        nav.insertAdjacentHTML(
          'beforeend',
          `
          <a id="legacy-premium" href="/i/premium">Premium</a>
          <a id="foreign-premium" href="https://example.org/i/premium_sign_up" data-testid="premium-signup-tab">Premium</a>
          <button id="premium-more" aria-haspopup="menu" aria-controls="premium-menu">More</button>`,
        );
        document
          .querySelector('#post')!
          .insertAdjacentHTML(
            'beforeend',
            `<div id="post-premium">${markup}</div>`,
          );
        document
          .querySelector('#account')!
          .setAttribute('aria-owns', 'premium-account-menu');
        document.body.insertAdjacentHTML(
          'beforeend',
          `
          <div role="menu" id="premium-menu"><div role="menuitem" id="more-premium">${markup}</div><button role="menuitem" id="premium-help">Help</button></div>
          <div role="menu" id="premium-account-menu"><div role="menuitem" id="account-premium">${markup}</div></div>`,
        );
      }, premiumSignup);
      const toggle = settings.getByRole('button', {
        name: 'Hide Premium',
        exact: true,
      });
      const premium = page.locator('#nav-premium');
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await expect(premium).toBeVisible();
      await toggle.click();
      for (const id of ['nav-premium', 'legacy-premium', 'more-premium']) {
        await expect(page.locator(`#${id}`)).toBeHidden();
      }
      for (const id of [
        'post-premium',
        'account-premium',
        'foreign-premium',
        'premium-help',
        'premium-more',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      // URL and test ID each identify the control, including on reused nodes.
      await premium.evaluate((el) => el.removeAttribute('data-testid'));
      await expect(premium).toBeHidden();
      await premium.evaluate((el) => el.setAttribute('href', '/help'));
      await expect(premium).toBeVisible();
      await premium.evaluate((el) =>
        el.setAttribute('data-testid', 'premium-signup-tab'),
      );
      await expect(premium).toBeHidden();
      await premium.evaluate((el) =>
        el.setAttribute('href', '/i/premium_sign_up/?source=nav'),
      );
      await page.evaluate((markup) => {
        const nav = document.querySelector('nav')!;
        nav.insertAdjacentHTML('beforeend', markup);
        nav.lastElementChild!.id = 'late-premium';
      }, premiumSignup);
      await expect(page.locator('#late-premium')).toBeHidden();
      await replaceNative(page, '#more-premium');
      await expect(page.locator('#more-premium')).toBeHidden();
      await toggle.click();
      for (const id of [
        'nav-premium',
        'legacy-premium',
        'more-premium',
        'late-premium',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await premium.click();
      await expect(premium).toHaveAttribute('data-native-click', 'true');
      await toggle.click();
      await expect(premium).toBeHidden();
      await setPreferences(settings, { enabled: false });
      await expect(premium).toBeVisible();
      await expect(page.locator('#more-premium')).toBeVisible();
      await setPreferences(settings, { enabled: true });
      await expect(premium).toBeHidden();
      await settings.getByRole('button', { name: 'Reset defaults' }).click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      for (const id of [
        'nav-premium',
        'legacy-premium',
        'more-premium',
        'late-premium',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
    });
  });

  test(`${variant}: localized trend links identify the same card for both Home settings`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.locator('#trends').evaluate((original) => {
        original.outerHTML = `<section id="sidebar-modules">
          <section id="local-trends"><h2>Tendencias</h2><a href="https://x.com/search?q=books&amp;src=trend_click">Books</a><a href="/explore/?lang=es">Mostrar más</a></section>
          <section id="news"><h2>Noticias</h2><a href="/explore/tabs/news">News</a><a href="/explore">Mostrar más</a></section>
          <section id="foreign-trends"><a href="https://example.org/search?q=books&amp;src=trend_click">Books</a><a href="/explore">Mostrar más</a></section></section>`;
      });
      const trends = page.locator('#local-trends');
      await setPreferences(settings, { hideTrends: true });
      await expect(trends).toBeHidden();
      await expect(page.locator('#news')).toBeVisible();
      await expect(page.locator('#foreign-trends')).toBeVisible();
      await setPreferences(settings, {
        minimalLayout: true,
        trendsOnHome: true,
        hideTrends: false,
      });
      await expect(trends).toBeVisible();
      await expect(trends).toHaveCSS('position', 'fixed');
      await expect(page.locator('#news')).toBeHidden();
      await expect(page.locator('#sidebar-modules')).not.toHaveAttribute(
        'data-cleanx-float-trends',
      );
      await trends
        .locator('a')
        .last()
        .evaluate((link) => link.setAttribute('href', '/help'));
      await expect(trends).toBeHidden();
      await trends
        .locator('a')
        .last()
        .evaluate((link) => link.setAttribute('href', '/explore'));
      await expect(trends).toBeVisible();
      await setPreferences(settings, { trendsOnHome: false });
      await expect(trends).toBeHidden();
      await setPreferences(settings, { enabled: false });
      await expect(trends).toBeVisible();
      await expect(page.locator('#news')).toBeVisible();
    });
  });

  test(`${variant}: attribute-only engagement, unread, and promoted updates reconcile in both directions`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.evaluate(() => {
        document
          .querySelector('nav a')!
          .insertAdjacentHTML(
            'beforeend',
            '<span id="changing-badge">3</span>',
          );
        document
          .querySelector('#timeline-cap')!
          .insertAdjacentHTML(
            'beforeend',
            '<ol><li data-index="11" id="changing-row"><article>A post<button id="changing-action" aria-label="Like"><span id="changing-count">16</span></button></article></li></ol>',
          );
      });
      await setPreferences(settings, {
        hideLikeCount: true,
        hideUnreadBadge: true,
        hidePromoted: true,
      });
      await expect(page.locator('#ad')).toBeHidden();
      const action = page.locator('#changing-action');
      const count = page.locator('#changing-count');
      await expect(count).toBeVisible();
      await action.evaluate((el) =>
        el.setAttribute('data-engagement-action', 'like'),
      );
      await expect(count).toBeHidden();
      await expect(action).toBeVisible();
      await action.evaluate((el) =>
        el.setAttribute('data-engagement-action', 'reply'),
      );
      await expect(count).toBeVisible();
      await action.evaluate((el) =>
        el.setAttribute('data-engagement-action', 'like'),
      );
      await expect(count).toBeHidden();
      await action.evaluate((el) =>
        el.removeAttribute('data-engagement-action'),
      );
      await expect(count).toBeVisible();
      const badge = page.locator('#changing-badge');
      await badge.evaluate((el) => el.setAttribute('data-unread-count', '3'));
      await expect(badge).toBeHidden();
      await badge.evaluate((el) => el.removeAttribute('data-unread-count'));
      await expect(badge).toBeVisible();
      const row = page.locator('#changing-row');
      await row.evaluate((el) => el.setAttribute('data-promoted', 'true'));
      await expect(row).toHaveCSS('height', '1px');
      await row.evaluate((el) => el.setAttribute('data-promoted', 'false'));
      await expect(row).toBeVisible();
      await row.evaluate((el) => el.setAttribute('data-promoted', 'true'));
      await expect(row).toBeHidden();
      await row.evaluate((el) => el.removeAttribute('data-promoted'));
      await expect(row).toBeVisible();
    });
  });
}

for (const variant of ['classic', 'modern']) {
  test(`${variant}: bookmark counts hide independently while native bookmark actions keep working`, async () => {
    await withFixture(variant, '/alice/status/123', async (page, settings) => {
      await page.evaluate((layout) => {
        const group = document.querySelector('#post [role="group"]')!;
        const wrapper =
          layout === 'modern' ? 'data-engagement-action="bookmark"' : '';
        const action = layout === 'classic' ? 'data-testid="bookmark"' : '';
        group.insertAdjacentHTML(
          'beforeend',
          `<span id="bookmark-slot" ${wrapper}><button id="bookmark-action" ${action} aria-label="Bookmark" aria-pressed="false"><span><svg data-icon="icon-bookmark" aria-hidden="true"></svg></span><span><span data-count id="bookmark-count">1,234</span></span></button></span><span ${wrapper}><button id="bookmark-without-count" ${action} aria-label="Bookmark"><span><svg data-icon="icon-bookmark" aria-hidden="true"></svg></span></button></span>`,
        );
        document
          .querySelector('#post-description')!
          .insertAdjacentHTML(
            'beforeend',
            '<span id="ordinary-bookmarks">1,234 bookmarks mentioned in a post</span>',
          );
        document
          .querySelector('nav')!
          .insertAdjacentHTML(
            'beforeend',
            '<a href="/i/bookmarks" id="keep-bookmarks-nav">Bookmarks <span>42</span></a>',
          );
        group.addEventListener('click', (event) => {
          const button = (event.target as Element).closest('#bookmark-action');
          if (!button) {
            return;
          }
          const bookmarked = button.getAttribute('aria-pressed') !== 'true';
          button.setAttribute('aria-pressed', String(bookmarked));
          button.setAttribute(
            'aria-label',
            bookmarked ? 'Remove bookmark' : 'Bookmark',
          );
          if (layout === 'classic') {
            button.setAttribute(
              'data-testid',
              bookmarked ? 'removeBookmark' : 'bookmark',
            );
          }
          button.querySelector('#bookmark-count')!.textContent = bookmarked
            ? '1,235'
            : '1,234';
        });
      }, variant);
      const count = page.locator('#bookmark-count');
      const action = page.locator('#bookmark-action');
      const likes = page.locator(
        '#post :is([data-testid="like"], [data-engagement-action="like"]) span',
      );
      await expect(count).toBeVisible();
      await setPreferences(settings, { hideBookmarkCount: true });
      await expect(count).toBeHidden();
      await expect(likes).toBeVisible();
      for (const selector of [
        '#bookmark-action',
        '#bookmark-action svg',
        '#bookmark-without-count',
        '#bookmark-without-count svg',
        '#keep-bookmarks-nav',
        '#keep-bookmarks-nav span',
        '#ordinary-bookmarks',
      ]) {
        await expect(page.locator(selector)).toBeVisible();
      }
      await expect(action).toHaveAccessibleName('Bookmark');
      await action.click();
      await expect(action).toHaveAttribute('aria-pressed', 'true');
      await expect(action).toHaveAccessibleName('Remove bookmark');
      await expect(count).toHaveText('1,235');
      await expect(count).toBeHidden();
      await action.click();
      await expect(action).toHaveAttribute('aria-pressed', 'false');
      await expect(action).toHaveAccessibleName('Bookmark');
      await expect(count).toBeHidden();
      await setPreferences(settings, { hideLikeCount: true });
      await expect(likes).toBeHidden();
      await expect(count).toBeHidden();
      await setPreferences(settings, { hideBookmarkCount: false });
      await expect(count).toBeVisible();
      await expect(likes).toBeHidden();
      await setPreferences(settings, {
        hideBookmarkCount: true,
        hideLikeCount: false,
      });
      await expect(likes).toBeVisible();
      // The same action and replacement wrappers also work in the timeline.
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await replaceNative(page, '#bookmark-slot');
      await expect(count).toBeHidden();
      for (const value of ['0', '1.2K', '12M']) {
        await count.evaluate((el, text) => {
          el.textContent = text;
        }, value);
        await expect(count).toBeHidden();
      }
      await action.click();
      await expect(action).toHaveAttribute('aria-pressed', 'true');
      await expect(count).toHaveText('1,235');
      await expect(count).toBeHidden();
      await setPreferences(settings, { enabled: false });
      await expect(count).toBeVisible();
      await expect(action).toHaveAccessibleName('Remove bookmark');
      await setPreferences(settings, { enabled: true });
      await expect(count).toBeHidden();
      await settings.getByRole('button', { name: 'Reset defaults' }).click();
      await expect(count).toBeVisible();
      await expect(likes).toBeVisible();
      await expect(
        settings.getByRole('switch', { name: 'Bookmark counts', exact: true }),
      ).not.toBeChecked();
    });
  });

  test(`${variant}: count controls cover modern view actions and post statistics independently`, async () => {
    await withFixture(variant, '/alice/status/123', async (page, settings) => {
      await page.evaluate(() => {
        const primary = document.querySelector(
          '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
        )!;
        const group = document.querySelector('#post [role="group"]')!;
        group.insertAdjacentHTML(
          'beforeend',
          `
          <div data-engagement-action="generic" id="view-label"><button aria-label="View count"><span>12</span></button></div>
          <div data-engagement-action="generic" id="view-icon"><button aria-label="Views"><svg data-icon="icon-bar-chart"></svg><span>34</span></button></div>
          <div data-engagement-action="generic" id="view-use"><button aria-label="Vues"><svg><use href="#icon-bar-chart"></use></svg><span>56</span></button></div>
          <div data-engagement-action="generic" id="other-generic"><button>Share</button></div>
          <div id="view-wrapper"><a href="/alice/status/123/analytics/?s=1">78 views</a></div>
          <div id="mixed-wrapper"><a id="mixed-views" href="/alice/status/123/analytics">90 views</a><button id="keep-action">Bookmark</button></div>
          <a class="keep-count-link" href="https://example.com/alice/status/123/analytics">External analytics</a>
          <a class="keep-count-link" href="/settings/analytics">Account analytics</a>
        `,
        );
        primary.insertAdjacentHTML(
          'beforeend',
          `
          <div id="post-statistics">
            <a id="detail-likes" href="/alice/status/123/likes/?source=post"><span>4</span> Likes</a>
            <a class="detail-reposts" href="/alice/status/123/retweets?source=post"><span>5</span> Reposts</a>
            <a class="detail-reposts" href="/alice/status/123/retweets/with_comments/?source=post">6 Quotes</a>
            <a class="detail-reposts" href="/alice/status/123/quotes/">7 Quotes</a>
          </div>
          <div data-testid="tweetText"><a class="keep-count-link" href="/alice/status/123/likes">A link in post text</a></div>
          <div class="whitespace-pre-wrap"><a class="keep-count-link" href="/alice/status/123/retweets">Modern post text</a></div>
          <div data-profile-bio><a class="keep-count-link" href="/alice/status/123/quotes">Bio link</a></div>
          <div role="dialog"><a class="keep-count-link" href="/alice/status/123/likes">Dialog link</a></div>
          <div role="menu"><a class="keep-count-link" href="/alice/status/123/retweets">Menu link</a></div>
          <a class="keep-count-link" href="/alice/likes">Profile likes tab</a>
          <a class="keep-count-link" href="https://example.com/alice/status/123/likes">External likes</a>
        `,
        );
        document.body.insertAdjacentHTML(
          'beforeend',
          '<a class="keep-count-link" href="/alice/status/123/likes">Outside the primary column</a>',
        );
        document
          .querySelector('#keep-action')!
          .addEventListener('click', (event) => {
            (event.currentTarget as HTMLElement).dataset.clicked = 'true';
          });
      });
      const views =
        '#views, #view-label, #view-icon, #view-use, #view-wrapper, #mixed-views';
      await setPreferences(settings, { hideViewCount: true });
      for (const action of await page.locator(views).all()) {
        await expect(action).toBeHidden();
      }
      await expect(page.locator('#other-generic')).toBeVisible();
      await expect(page.locator('#mixed-wrapper')).toBeVisible();
      await page.locator('#keep-action').click();
      await expect(page.locator('#keep-action')).toHaveAttribute(
        'data-clicked',
        'true',
      );
      await expect(page.locator('#detail-likes')).toBeVisible();
      await setPreferences(settings, { hideLikeCount: true });
      await expect(page.locator('#detail-likes')).toBeHidden();
      for (const link of await page.locator('.detail-reposts').all()) {
        await expect(link).toBeVisible();
      }
      await setPreferences(settings, {
        hideLikeCount: false,
        hideRepostCount: true,
      });
      await expect(page.locator('#detail-likes')).toBeVisible();
      for (const link of await page.locator('.detail-reposts').all()) {
        await expect(link).toBeHidden();
      }
      await setPreferences(settings, { hideLikeCount: true });
      for (const link of await page.locator('.keep-count-link').all()) {
        await expect(link).toBeVisible();
      }
      await expect(
        page.locator(
          '#post :is([data-testid="like"], [data-engagement-action="like"])',
        ),
      ).toBeVisible();
      await expect(
        page.locator(
          '#post :is([data-testid="retweet"], [data-engagement-action="repost"])',
        ),
      ).toBeVisible();
      await replaceNative(page, '#view-use');
      await replaceNative(page, '#post-statistics');
      await expect(page.locator('#view-use')).toBeHidden();
      await expect(page.locator('#detail-likes')).toBeHidden();
      await setPreferences(settings, { enabled: false });
      for (const item of await page
        .locator(`${views}, #detail-likes, .detail-reposts`)
        .all()) {
        await expect(item).toBeVisible();
      }
      await setPreferences(settings, { enabled: true });
      await expect(page.locator('#view-use')).toBeHidden();
      await settings.getByRole('button', { name: 'Reset defaults' }).click();
      await expect(page.locator('#detail-likes')).toBeVisible();
      await expect(page.locator('#view-use')).toBeVisible();
    });
  });

  test(`${variant}: Home tab rows and virtualized post borders preserve other content`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.evaluate((modern) => {
        const primary = document.querySelector(
          '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
        )!;
        primary.insertAdjacentHTML(
          'afterbegin',
          `
          <header data-page-header><button id="keep-back">Back</button>
            <div id="home-tab-row" ${modern ? 'data-orientation="horizontal"' : ''}>
              <div><nav role="navigation"><div data-testid="ScrollSnap-List" role="tablist"><button role="tab">Following</button></div></nav></div>
              <button id="manage-timelines">Manage timelines</button>
            </div><button id="keep-header-action">Header action</button>
          </header>
        `,
        );
        primary.insertAdjacentHTML(
          'beforeend',
          `
          <ol><li data-index="10"><div id="virtual-post" style="border-bottom:2px solid rgb(100,100,100);background:rgb(40,50,60)"><article>A post<div id="keep-card-border" style="border-bottom:2px solid rgb(100,100,100)">Embedded card</div></article></div></li>
            <li data-index="11"><div id="keep-row-border" style="border-bottom:2px solid rgb(100,100,100)">An unrelated row</div></li></ol>
          <article><div class="keep-tabs" role="tablist"><button role="tab">Post tabs</button></div></article>
          <div role="dialog"><div class="keep-tabs" role="tablist"><button role="tab">Dialog tabs</button></div></div>
          <form><div class="keep-tabs" role="tablist"><button role="tab">Form tabs</button></div></form>
        `,
        );
      }, variant === 'modern');
      const height = await page
        .locator('#virtual-post')
        .evaluate((el) => el.getBoundingClientRect().height);
      await setPreferences(settings, { hideTimelineTabs: true });
      await expect(page.locator('#home-tab-row')).toBeHidden();
      await expect(page.locator('#manage-timelines')).toBeHidden();
      await expect(page.locator('#keep-back')).toBeVisible();
      await expect(page.locator('#keep-header-action')).toBeVisible();
      for (const tabs of await page.locator('.keep-tabs').all()) {
        await expect(tabs).toBeVisible();
      }
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-color',
        'rgb(100, 100, 100)',
      );
      await setPreferences(settings, { hidePostBorders: true });
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      );
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-width',
        '2px',
      );
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'background-color',
        'rgb(40, 50, 60)',
      );
      expect(
        await page
          .locator('#virtual-post')
          .evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(height);
      for (const id of ['keep-card-border', 'keep-row-border']) {
        await expect(page.locator(`#${id}`)).toHaveCSS(
          'border-bottom-color',
          'rgb(100, 100, 100)',
        );
      }
      await replaceNative(page, '#home-tab-row');
      await replaceNative(page, '#virtual-post');
      await expect(page.locator('#home-tab-row')).toBeHidden();
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      );
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await expect(page.locator('#home-tab-row')).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/home'));
      await expect(page.locator('#home-tab-row')).toBeHidden();
      await setPreferences(settings, { hideTimelineTabs: false });
      await expect(page.locator('#home-tab-row')).toBeVisible();
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      );
      await setPreferences(settings, { enabled: false });
      await expect(page.locator('#virtual-post')).toHaveCSS(
        'border-bottom-color',
        'rgb(100, 100, 100)',
      );
    });
  });

  test(`${variant}: account badges and nested sidebar search stay scoped and reversible`, async () => {
    await withFixture(variant, '/home', async (page, settings) => {
      await page.evaluate(() => {
        const account = document.querySelector('#account')!;
        account.insertAdjacentHTML(
          'beforeend',
          '<span id="account-dot" class="bg-btn-brand" style="display:block;width:8px;height:8px;background:blue"></span>',
        );
        const search = document.querySelector('form[role="search"]')!;
        search.insertAdjacentHTML(
          'beforeend',
          '<div><div><div><div id="search-input-group" data-slot="xds-combobox-input-group" style="padding:2px;border:2px solid rgb(100,100,100);background:rgb(40,40,40)"><input aria-label="Nested search" role="combobox"></div></div></div></div>',
        );
        document.body.insertAdjacentHTML(
          'beforeend',
          '<div role="dialog"><button data-slot="xds-menu-trigger"><span id="keep-menu-dot" class="bg-btn-brand" style="display:block;width:8px;height:8px;background:blue"></span>Menu</button><div id="keep-input-group" data-slot="xds-combobox-input-group" style="border:2px solid rgb(100,100,100);background:rgb(40,40,40)"><input aria-label="Dialog input"></div></div>',
        );
      });
      const dimensions = () =>
        page.locator('#search-input-group').evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return [rect.width, rect.height];
        });
      const before = await dimensions();
      await setPreferences(settings, { hideUnreadBadge: true });
      await expect(page.locator('#account-dot')).toBeHidden();
      await expect(page.locator('#keep-menu-dot')).toBeVisible();
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'background-color',
        'rgb(40, 40, 40)',
      );
      await page.locator('#account').click();
      await expect(page.locator('#account-menu')).toBeVisible();
      await setPreferences(settings, { transparentSearch: true });
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      );
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      );
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'border-bottom-width',
        '2px',
      );
      expect(await dimensions()).toEqual(before);
      await expect(page.locator('#keep-input-group')).toHaveCSS(
        'background-color',
        'rgb(40, 40, 40)',
      );
      await replaceNative(page, '#account-dot');
      await replaceNative(page, '#search-input-group');
      await expect(page.locator('#account-dot')).toBeHidden();
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      );
      await setPreferences(settings, {
        hideUnreadBadge: false,
        hideSearch: true,
      });
      await expect(page.locator('#account-dot')).toBeVisible();
      await expect(page.locator('#search-input-group')).toBeHidden();
      await setPreferences(settings, {
        hideSearch: false,
        transparentSearch: false,
      });
      await expect(page.locator('#search-input-group')).toBeVisible();
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'background-color',
        'rgb(40, 40, 40)',
      );
      await setPreferences(settings, {
        hideUnreadBadge: true,
        transparentSearch: true,
      });
      await setPreferences(settings, { enabled: false });
      await expect(page.locator('#account-dot')).toBeVisible();
      await expect(page.locator('#search-input-group')).toHaveCSS(
        'background-color',
        'rgb(40, 40, 40)',
      );
    });
  });
}
