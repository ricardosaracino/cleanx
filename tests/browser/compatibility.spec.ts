import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import {
  closeModal,
  finishModalSamples,
  openModal,
  sampleModalLayout,
  settleModal,
} from '../support/modals.ts';
import {
  addProfileConnections,
  addProfileToolbar,
} from '../support/profile.ts';
import { addNavigationCases, renderContentPage } from '../support/rollouts.ts';

// Supply an unpacked, unmodified Minimal Twitter release to exercise both real extensions.
for (const referenceFirst of [true, false]) {
  for (const layout of ['classic', 'modern']) {
    test(`Minimal Twitter coexistence (${layout}, ${referenceFirst ? 'reference' : 'CleanX'} loaded first)`, async () => {
      test.skip(
        !process.env.CLEANX_REFERENCE_PATH,
        'Set CLEANX_REFERENCE_PATH to an unpacked Minimal Twitter Chrome build.',
      );
      const app = await launchCleanX({
        referencePath: process.env.CLEANX_REFERENCE_PATH,
        referenceFirst,
      });
      try {
        const html = await layoutFixture(layout);
        await app.context.route('https://x.com/**', (route) =>
          route.fulfill({ contentType: 'text/html', body: html }),
        );
        await app.context.route(
          'https://raw.githubusercontent.com/**',
          (route) => route.abort(),
        );
        const page = await app.context.newPage();
        await page.goto('https://x.com/alice');
        await addNavigationCases(page);
        await addProfileToolbar(page);
        await addProfileConnections(page);
        await page.locator('#timeline-cap').evaluate((timeline) => {
          timeline.insertAdjacentHTML(
            'beforeend',
            '<div id="profile-suggestions"><div><h2>Follower suggestions</h2></div><div><a href="/bob"><span class="x-avatar">B</span>Bob</a><button>Follow</button></div></div>',
          );
        });
        await expect(
          page.locator('link[id^="mt-"], style[id^="mt-"]').first(),
        ).toBeAttached();
        const referenceStyles = await page.locator('[id^="mt-style-"]').count();
        expect(referenceStyles).toBeGreaterThan(0);
        await setPreferences(app.settings, {
          hideBio: true,
          'hideNav.calls': true,
          'hideNav.creatorStudio': true,
          minimalLayout: true,
          timelineWidth: 1000,
          centerNavigation: true,
          hideGrokDrawer: true,
          hideGrokSummaries: true,
          hideFollowCount: true,
          hideMutualFollowers: true,
          hideSuggestions: true,
          navigationLabels: 'never',
        });
        await expect(page.locator('#bio')).toBeHidden();
        await expect(page.locator('#calls')).toBeHidden();
        await expect(page.locator('#studio')).toBeHidden();
        for (const id of [
          'profile-search',
          'profile-summary',
          'following-link',
          'followers-link',
          'mutual-frame',
          'profile-suggestions',
        ]) {
          await expect(page.locator(`#${id}`)).toBeHidden();
        }
        await expect(page.locator('#affiliates')).toBeVisible();
        await page.evaluate(() => scrollTo(0, 800));
        await expect
          .poll(() =>
            page
              .locator('#profile-toolbar')
              .evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
          )
          .toBeLessThanOrEqual(1);
        await expect(page.locator('#profile-back')).toBeInViewport();
        await page.locator('#profile-follow').click();
        await expect(page.locator('#profile-follow')).toHaveText('Following');
        await page.evaluate(() => scrollTo(0, 0));
        for (const label of ['#chat-label', '#more-label', '#account-copy']) {
          await expect(page.locator(label)).toBeHidden();
        }
        await expect(page.locator('#timeline-cap')).toHaveCSS('width', '998px');
        await expect(page.locator('[aria-label="Post"]')).toHaveCSS(
          'position',
          'fixed',
        );
        await expect(page.locator('#account')).toBeInViewport();
        await settleModal(page);
        const background = await sampleModalLayout(page);
        await openModal(page, '/compose/post', 'url-first');
        await expect(
          page.getByRole('textbox', { name: 'Reply text' }),
        ).toBeVisible();
        await closeModal(page, '/alice', 'dom-first');
        for (const frame of await finishModalSamples(page)) {
          expect(frame.width).toBeCloseTo(background.width, 0);
          expect(frame.left).toBeCloseTo(background.left, 0);
          expect(frame.sidebar).toBe('hidden');
          expect(frame.profile).toBe(true);
          expect(frame.headerTop).toBe(background.headerTop);
        }
        await expect
          .poll(() =>
            page.evaluate(() => {
              const account = document
                .querySelector('#account')!
                .getBoundingClientRect();
              const nav = document
                .querySelector('nav')!
                .getBoundingClientRect();
              const more = document
                .querySelector('#nav-more')!
                .getBoundingClientRect();
              return account.top - Math.max(nav.bottom, more.bottom);
            }),
          )
          .toBeLessThanOrEqual(24);
        await app.settings
          .getByRole('switch', { name: 'Enable CleanX' })
          .uncheck();
        await expect(page.locator('#bio')).toBeVisible();
        await expect(page.locator('#calls')).toBeVisible();
        await expect(page.locator('#following-link')).toBeVisible();
        await expect(page.locator('#mutual-frame')).toBeVisible();
        await expect(page.locator('#profile-summary')).toBeVisible();
        await expect(page.locator('#profile-suggestions')).toBeVisible();
        await expect(page.locator('[id^="mt-style-"]')).toHaveCount(
          referenceStyles,
        );
        await expect(page.locator('#cleanx-styles')).toHaveCount(0);
        await setPreferences(app.settings, { enabled: true });
        await renderContentPage(page, '/notifications');
        await expect(page.locator('#page-shell')).toHaveCSS('width', '998px');
        await expect(page.locator('#content-row')).toHaveCSS('width', '998px');
        await renderContentPage(page, '/search?q=cleanx');
        await expect(
          page.locator('[data-testid="sidebarColumn"], main ~ aside'),
        ).toHaveCSS('display', 'none');
        await expect(page.locator('#page-shell')).toHaveCSS('width', '998px');
      } finally {
        await app.close();
      }
    });
  }
}
