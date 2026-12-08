import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

const sidebarSelector = '[data-testid="sidebarColumn"], main ~ aside';
const primarySelector =
  '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]';

async function searchFixture(variant: string): Promise<string> {
  return (await layoutFixture(variant)).replace(
    '</body>',
    `<script>
      const primary = document.querySelector('${primarySelector}');
      primary.innerHTML = '<header data-page-header><form role="search" id="results-search"><input role="combobox" aria-label="Search query" value="cleanx"></form></header><nav role="tablist" aria-label="Search results"><button role="tab" aria-selected="true">Top</button><button role="tab" aria-selected="false">Latest</button><button role="tab" aria-selected="false">People</button><button role="tab" aria-selected="false">Media</button><button role="tab" aria-selected="false">Lists</button></nav><section role="feed"><article id="search-result">A matching post</article></section>';
      primary.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        history.pushState({}, '', '/search?q=' + encodeURIComponent(primary.querySelector('input').value));
      });
      primary.querySelectorAll('[role="tab"]').forEach(tab => tab.addEventListener('click', () => {
        primary.querySelectorAll('[role="tab"]').forEach(item => item.setAttribute('aria-selected', String(item === tab)));
      }));
      document.querySelector('${sidebarSelector}').insertAdjacentHTML('afterbegin', '<section id="search-filters"><h2>Search filters</h2><fieldset><legend>People</legend><label><input type="radio" name="people" checked>From anyone</label><label><input type="radio" name="people">People you follow</label></fieldset><fieldset><legend>Location</legend><label><input type="radio" name="location" checked>Anywhere</label><label><input type="radio" name="location">Near you</label></fieldset><a href="/search-advanced">Advanced search</a></section><section id="live-panel">Live on X</section><section id="news-panel">Today’s News</section>');
    </script></body>`,
  );
}

for (const variant of ['classic', 'modern']) {
  test(`${variant}: Search hides the whole sidebar while its query and tabs remain usable`, async () => {
    const app = await launchCleanX();
    try {
      const html = await searchFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
        hideSearch: false,
        trendsOnHome: true,
        hideTimelineTabs: true,
      });
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/search?q=cleanx');
      const sidebar = page.locator(sidebarSelector);
      await expect(sidebar).toHaveCSS('display', 'none');
      for (const selector of [
        '#search-filters',
        '#live-panel',
        '#news-panel',
        '#trends',
        'form',
      ]) {
        await expect(sidebar.locator(selector)).toBeAttached();
        await expect(sidebar.locator(selector)).toBeHidden();
      }
      const query = page.getByRole('combobox', { name: 'Search query' });
      await query.fill('another query');
      await query.press('Enter');
      await expect(page).toHaveURL('https://x.com/search?q=another%20query');
      const tabs = page.getByRole('tablist', { name: 'Search results' });
      await expect(tabs.getByRole('tab')).toHaveCount(5);
      await tabs.getByRole('tab', { name: 'Latest' }).click();
      await expect(tabs.getByRole('tab', { name: 'Latest' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.locator('#search-result')).toBeVisible();
      await expect(sidebar).toBeHidden();
      await setPreferences(app.settings, { hideSearch: true });
      await expect(query).toBeVisible();
      await expect(tabs).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${variant}: Search stays centered and sidebar-free through resizing, replacement, history, and pause`, async () => {
    const app = await launchCleanX();
    try {
      const html = await searchFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, {
        minimalLayout: true,
        trendsOnHome: true,
        hideSearch: false,
      });
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      const sidebar = page.locator(sidebarSelector);
      await expect(sidebar.locator('form')).toBeVisible();
      await expect(sidebar.locator('#trends')).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/search?q=cleanx'));
      await expect(sidebar).toHaveCSS('display', 'none');

      for (const timelineWidth of [null, 600, 800, 1000]) {
        await setPreferences(app.settings, { timelineWidth });
        for (const width of [1920, 1100, 1099, 988, 987, 800, 1920]) {
          await page.setViewportSize({ width, height: 916 });
          await expect(sidebar).toHaveCSS('display', 'none');
          await expect
            .poll(() =>
              page.locator(primarySelector).evaluate((primary) => {
                const bounds = primary.getBoundingClientRect();
                return (
                  document.documentElement.scrollWidth <= innerWidth &&
                  bounds.left >= 0 &&
                  bounds.right <= document.documentElement.clientWidth
                );
              }),
            )
            .toBe(true);
          if (width === 1920) {
            await expect(page.locator(primarySelector)).toHaveCSS(
              'width',
              `${timelineWidth ?? 600}px`,
            );
            await expect
              .poll(() =>
                page.locator(primarySelector).evaluate((primary) => {
                  const bounds = primary.getBoundingClientRect();
                  return Math.abs(
                    (bounds.left + bounds.right) / 2 - innerWidth / 2,
                  );
                }),
              )
              .toBeLessThanOrEqual(1);
          }
        }
      }

      const replacement = await sidebar.evaluate(async (original) => {
        const next = original.cloneNode(true) as Element;
        for (const element of [next, ...next.querySelectorAll('*')]) {
          for (const name of element.getAttributeNames()) {
            if (name.startsWith('data-cleanx-')) {
              element.removeAttribute(name);
            }
          }
        }
        original.replaceWith(next);
        const immediate = getComputedStyle(next).display;
        await new Promise(requestAnimationFrame);
        next.insertAdjacentHTML(
          'beforeend',
          '<section id="delayed-news" style="position:fixed;visibility:visible">Delayed news</section>',
        );
        return [immediate, getComputedStyle(next).display];
      });
      expect(replacement).toEqual(['none', 'none']);
      await expect(page.locator('#delayed-news')).toBeHidden();
      await page.evaluate(() => history.pushState({}, '', '/i/chat'));
      await expect(sidebar).toBeVisible();
      await page.goBack();
      await expect(sidebar).toHaveCSS('display', 'none');
      await page.goForward();
      await expect(sidebar).toBeVisible();
      await page.evaluate(() => history.pushState({}, '', '/search/'));
      await expect(sidebar).toHaveCSS('display', 'none');

      await setPreferences(app.settings, { minimalLayout: false });
      await expect(sidebar).toBeVisible();
      await expect(page.locator('#search-filters')).toBeVisible();
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(sidebar).toHaveCSS('display', 'none');
      await setPreferences(app.settings, { enabled: false });
      await expect(sidebar).toBeVisible();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
      await setPreferences(app.settings, { enabled: true });
      await expect(sidebar).toHaveCSS('display', 'none');
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(sidebar).toBeVisible();
      await expect(page.locator('#search-filters')).toBeVisible();
      await expect(page.locator('#cleanx-styles')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}
