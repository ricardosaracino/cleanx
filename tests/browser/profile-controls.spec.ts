import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

const details = `
  <span data-slot="xds-avatar" role="img" aria-label="Alice">A</span>
  <p class="keep-name">Alice</p><button class="keep-follow" data-testid="42-unfollow">Following</button>
  <div class="bio-row" style="padding:12px">
    <div><div data-testid="UserDescription" class="field-bio">A bio <a class="bio-link" href="/other/following">Profile link</a></div></div>
    <div class="translation-row" style="padding:10px"><button class="translate">Show translation</button><div data-testid="UserDescriptionTranslation" class="translated">Not followed by anyone you’re following</div></div>
    <div><div data-profile-bio><span class="keep-empty-bio">Not followed by anyone you’re following</span></div></div>
  </div>
  <div class="metadata-row">
    <span><span data-testid="UserProfessionalCategory" class="field-category">Software company</span></span>
    <span data-testid="UserLocation" class="field-location">Earth</span>
    <span data-testid="UserUrl" class="field-website"><a href="https://example.org">Website</a></span>
    <span class="keep-joined">Joined January 2020</span>
  </div>
  <div class="count-row" style="padding:12px"><span><a class="field-count" href="/alice/following/?preview=1">12 Following</a></span><span><a class="field-count" href="/alice/verified_followers?preview=1">256 Followers</a></span></div>
  <div class="empty-follow-row" style="padding:12px;margin-block:10px;min-height:64px"><p><span class="empty-follow-message">Not followed by anyone you’re following</span></p></div>
  <div class="mutual-row" style="padding:12px"><div><span class="x-avatar">B</span><a class="field-mutual" href="/alice/followers_you_follow/?preview=1">Followed by Bob</a></div></div>`;

for (const variant of ['classic', 'modern']) {
  test(`${variant}: profile detail toggles apply independently to dynamic cards and restore fields`, async () => {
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
              .replaceAll(
                'Not followed by anyone you’re following',
                "Not  followed\nby anyone\u00a0you're following",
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
          <div data-slot="xds-popover-surface" id="unrelated"><span data-slot="xds-avatar">A</span><div data-testid="UserDescription">Not a profile</div><a href="https://example.org/alice/following">External link</a><p class="empty-follow-message">Not followed by anyone you’re following</p></div>`,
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
        hideFollowCount:
          '.field-count, .count-row, .empty-follow-message, .empty-follow-row',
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
        await expect(
          page.locator('#unrelated .empty-follow-message'),
        ).toBeVisible();
        if (key === 'hideFollowCount') {
          for (const surface of ['#profile', '#known-card', '#generic-card']) {
            await expect(
              page.locator(`${surface} .keep-empty-bio`),
            ).toBeVisible();
            expect(
              await page
                .locator(`${surface} .empty-follow-row`)
                .evaluate((element) => element.getBoundingClientRect().height),
            ).toBe(0);
          }
          // Reused and replaced message nodes must not leave stale hiding marks.
          await page
            .locator('#profile .empty-follow-message')
            .evaluate((el) => {
              el.textContent = 'Followed by Bob';
            });
          await expect(
            page.locator('#profile .empty-follow-row'),
          ).toBeVisible();
          await page.locator('#profile .empty-follow-row').evaluate((el) => {
            el.innerHTML = `<p><span class="empty-follow-message">Not followed <span>by anyone</span> you're following</span></p>`;
          });
          await expect(page.locator('#profile .empty-follow-row')).toBeHidden();
        }
        await setPreferences(app.settings, { [key]: false });
        if (key === 'hideFollowCount') {
          for (const surface of ['#profile', '#known-card', '#generic-card']) {
            await expect(
              page.locator(`${surface} .empty-follow-row`),
            ).toBeVisible();
          }
        }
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
      await expect(
        page.locator('#generic-card .empty-follow-row'),
      ).toBeVisible();
      await expect(page.locator('#generic-card .mutual-row')).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#generic-card .bio-row')).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#generic-card .bio-row')).toBeVisible();
      await expect(page.locator('#generic-card .count-row')).toBeVisible();
      await expect(
        page.locator('#generic-card .empty-follow-row'),
      ).toBeVisible();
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
}

for (const name of ['Professional category', 'Verification banner']) {
  test(`${name} defaults off, persists and syncs between options and popup`, async () => {
    const app = await launchCleanX();
    try {
      const toggle = app.settings.getByRole('switch', {
        name,
        exact: true,
      });
      await expect(toggle).not.toBeChecked();
      await toggle.check();
      await expect(app.settings.locator('#save-status')).toContainText('Saved');
      await app.settings.reload();
      await expect(toggle).toBeChecked();
      const popup = await app.context.newPage();
      await popup.goto(`chrome-extension://${app.id}/popup.html`);
      const popupToggle = popup.getByRole('switch', {
        name,
        exact: true,
      });
      await expect(popupToggle).toBeChecked();
      await popupToggle.uncheck();
      await expect(toggle).not.toBeChecked();
      await toggle.check();
      await expect(popupToggle).toBeChecked();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(toggle).not.toBeChecked();
      await expect(popupToggle).not.toBeChecked();
    } finally {
      await app.close();
    }
  });
}
