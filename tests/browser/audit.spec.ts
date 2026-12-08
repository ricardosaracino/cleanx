import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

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
