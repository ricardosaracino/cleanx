import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

// Reproduce the screenshot's callout without relying on its color or utility classes.
const banner = `
  <section class="verification-banner" style="padding:16px;background:seagreen">
    <button class="dismiss-verification" aria-label="Dismiss"><svg aria-hidden="true"></svg></button>
    <div>
      <div><span class="verification-heading">You aren’t verified yet</span><svg aria-hidden="true"></svg></div>
      <p>Get verified for boosted replies, analytics, ad-free browsing, and more. Upgrade your profile now.</p>
      <a class="get-verified" href="/i/verified-get-verified?source=profile">Get verified</a>
    </div>
  </section>`;

for (const variant of ['classic', 'modern']) {
  test(`${variant}: Verification banner hides the complete profile callout and restores native content`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice/media?filter=photo');
      const markup =
        variant === 'classic'
          ? banner.replace(
              '<a class="get-verified"',
              '<a role="button" class="get-verified"',
            )
          : banner.replace(
              '<a class="get-verified" href="/i/verified-get-verified?source=profile">Get verified</a>',
              '<button class="get-verified" aria-label="Get verified"><span>Get</span> verified</button>',
            );
      await page.evaluate(
        ({ markup, variant }) => {
          const profile = document.querySelector('#profile')!;
          const space = document.createElement('div');
          space.id = 'verification-space';
          space.style.cssText = 'padding:12px;min-height:180px';
          space.innerHTML = markup;
          if (variant === 'classic') {
            profile.append(space);
          } else {
            document.querySelector('#profile-cap')!.after(space);
          }
          space
            .querySelector('.get-verified')!
            .addEventListener('click', (event) => {
              event.preventDefault();
              space.dataset.activated = 'true';
            });
          space
            .querySelector('.dismiss-verification')!
            .addEventListener('click', () => {
              space.remove();
            });
          for (const selector of [
            '#bio',
            '#post',
            '[data-testid="sidebarColumn"], main ~ aside',
          ]) {
            document
              .querySelector(selector)!
              .insertAdjacentHTML(
                'beforeend',
                `<div class="keep-verification">${markup}</div>`,
              );
          }
          profile.insertAdjacentHTML(
            'beforeend',
            `
          <a id="inline-verify" href="/i/premium">Get verified</a>
          <div id="other-promotion">${markup.replace('You aren’t verified yet', 'Upgrade to Premium')}</div>
          <div data-testid="HoverCard" class="keep-verification">${markup}</div>
          <form class="keep-verification">${markup}</form>`,
          );
          document
            .querySelector('[role="tablist"]')!
            .insertAdjacentHTML(
              'afterend',
              `<div class="keep-verification">${markup}</div>`,
            );
          document.body.insertAdjacentHTML(
            'beforeend',
            `
          <div role="dialog" class="keep-verification">${markup}</div>
          <div data-testid="HoverCard" class="keep-verification">${markup}</div>`,
          );
        },
        { markup, variant },
      );
      const space = page.locator('#verification-space');
      const toggle = app.settings.getByRole('switch', {
        name: 'Verification banner',
        exact: true,
      });
      const tabs = page.getByRole('tablist');
      const nativeTabsTop = await tabs.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      await expect(toggle).not.toBeChecked();
      await expect(space).toBeVisible();
      await toggle.check();
      await expect(space).toBeHidden();
      expect(
        await space.evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(0);
      expect(
        await tabs.evaluate((el) => el.getBoundingClientRect().top),
      ).toBeLessThan(nativeTabsTop - 100);
      for (const element of await page
        .locator(
          '.keep-verification, #inline-verify, #other-promotion, #joined, #follower-count, [role="tablist"]',
        )
        .all()) {
        await expect(element).toBeVisible();
      }
      // Minimal layout has no bearing on the independent banner switch.
      await setPreferences(app.settings, { minimalLayout: true });
      await expect(space).toBeHidden();
      await toggle.uncheck();
      await expect(space).toBeVisible();
      await space.locator('.get-verified').click();
      await expect(space).toHaveAttribute('data-activated', 'true');
      await space.locator('.dismiss-verification').click();
      await expect(space).toHaveCount(0);
      await setPreferences(app.settings, { minimalLayout: false });

      // Delayed/replaced cards, reused text nodes, and controls that hydrate later.
      await toggle.check();
      await page.evaluate(
        (markup) => {
          document
            .querySelector('[role="tablist"]')!
            .insertAdjacentHTML(
              'beforebegin',
              `<div id="verification-space" style="padding:12px;min-height:180px">${markup}</div>`,
            );
        },
        markup
          .replace('Get verified</', 'Learn more</')
          .replace('aria-label="Get verified"', 'aria-label="Learn more"'),
      );
      await expect(space).toBeVisible();
      await space.locator('.get-verified').evaluate((el) => {
        el.textContent = 'Get verified';
        el.setAttribute('aria-label', 'Get verified');
      });
      await expect(space).toBeHidden();
      await space.locator('.verification-heading').evaluate((el) => {
        el.textContent = 'Upgrade to Premium';
      });
      await expect(space).toBeVisible();
      await space.locator('.verification-heading').evaluate((el) => {
        el.textContent = " You  aren't\nverified\u00a0yet ";
      });
      await expect(space).toBeHidden();
      await space.evaluate((el, markup) => {
        el.innerHTML = markup;
      }, markup);
      await expect(space.locator('.get-verified')).toBeHidden();
      for (const path of [
        '/alice/all',
        '/alice/with_replies',
        '/alice/media?filter=photo',
      ]) {
        await page.evaluate((path) => history.pushState({}, '', path), path);
        await expect(space).toBeHidden();
      }
      // A native composer retains the background profile route.
      await page.locator('[aria-label="Post"]').click();
      await expect(page.locator('#composer')).toBeVisible();
      await expect(space).toBeHidden();
      await page.locator('#close-composer').click();
      await expect(page).toHaveURL('https://x.com/alice/media?filter=photo');
      for (const path of ['/home', '/alice/followers']) {
        await page.evaluate((path) => history.pushState({}, '', path), path);
        await expect(space).toBeVisible();
      }
      await page.evaluate(() => history.pushState({}, '', '/alice'));
      await expect(space).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(space).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(space).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(toggle).not.toBeChecked();
      await expect(space).toBeVisible();
      expect(await page.locator('[data-cleanx-hidden]').count()).toBe(0);
    } finally {
      await app.close();
    }
  });

  test(`${variant}: native visitor upsell hides its entire container without relying on text or header hydration`, async () => {
    const app = await launchCleanX();
    try {
      const markup = await readFile(
        'tests/fixtures/verification-visitor.html',
        'utf8',
      );
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice/media?filter=photo');
      await page.addStyleTag({
        content: `
        #visitor-space { padding:12px; min-height:180px; }
        [data-testid="verified_profile_visitor_upsell"] { position:relative; padding:16px; border-radius:12px; }
        [data-testid="verified_profile_visitor_upsell"] > button { position:absolute; top:8px; right:8px; width:24px; height:24px; }
        [data-testid="verified_profile_visitor_upsell"] svg { width:22px; height:22px; }
      `,
      });
      await page.evaluate((markup) => {
        const space = document.createElement('div');
        space.id = 'visitor-space';
        space.innerHTML = markup;
        document.querySelector('[role="tablist"]')!.before(space);
        const card = space.firstElementChild!;
        card.querySelector('a')!.addEventListener('click', (event) => {
          event.preventDefault();
          card.setAttribute('data-native-click', 'true');
        });
        card
          .querySelector('button')!
          .addEventListener('click', () => card.remove());
        for (const selector of [
          '#bio',
          '#post',
          '[data-testid="sidebarColumn"], main ~ aside',
        ]) {
          document
            .querySelector(selector)!
            .insertAdjacentHTML(
              'beforeend',
              `<div data-keep-visitor>${markup}</div>`,
            );
        }
        document.querySelector('#profile')!.insertAdjacentHTML(
          'beforeend',
          `
          <form data-keep-visitor>${markup}</form>
          <div data-testid="HoverCard" data-keep-visitor>${markup}</div>
          <div data-slot="xds-popover-surface" data-keep-visitor>${markup}</div>
          <div role="dialog" data-keep-visitor>${markup}</div>`,
        );
        document.body.insertAdjacentHTML(
          'beforeend',
          `<div data-keep-visitor>${markup}</div>`,
        );
      }, markup);
      const space = page.locator('#visitor-space');
      const card = space.locator(':scope > div');
      const close = card.locator(':scope > button');
      const toggle = app.settings.getByRole('switch', {
        name: 'Verification banner',
        exact: true,
      });
      const tabs = page.getByRole('tablist');
      const originalTop = await tabs.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      await expect(card).toBeVisible();
      await expect(close).toBeVisible();
      await toggle.check();
      await expect(card).toBeHidden();
      await expect(close).toBeHidden();
      await expect(card.locator('a')).toBeHidden();
      expect(
        await card.evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(0);
      expect(
        await space.evaluate((el) => el.getBoundingClientRect().height),
      ).toBe(0);
      expect(
        await tabs.evaluate((el) => el.getBoundingClientRect().top),
      ).toBeLessThan(originalTop - 100);
      await expect(page.locator('#joined')).toBeVisible();
      await expect(tabs).toBeVisible();
      for (const copy of await page
        .locator(
          '[data-keep-visitor] [data-testid="verified_profile_visitor_upsell"]',
        )
        .all()) {
        await expect(copy).toBeVisible();
      }

      // A different locale and no recognizable action label still hide as one card.
      await card
        .locator(':scope > div > div')
        .first()
        .evaluate((el) => {
          el.textContent = 'Todavía no tienes verificación';
        });
      await card.locator('a').evaluate((el) => {
        el.textContent = 'Verificarme';
      });
      await toggle.uncheck();
      await expect(card).toBeVisible();
      await expect(close).toBeVisible();
      await toggle.check();
      await expect(card).toBeHidden();
      await toggle.uncheck();
      await card.locator('a').click();
      await expect(card).toHaveAttribute('data-native-click', 'true');
      await close.click();
      await expect(card).toHaveCount(0);

      // The next profile can mount its upsell before either header metadata or tabs.
      await toggle.check();
      await page.evaluate((markup) => {
        document.querySelector('#profile')!.remove();
        document.querySelector('[role="tablist"]')!.remove();
        document.querySelector('#visitor-space')!.innerHTML = markup;
        document
          .querySelector('#visitor-space > div')!
          .removeAttribute('data-testid');
      }, markup);
      await expect(card).toBeVisible();
      await card.evaluate((el) =>
        el.setAttribute('data-testid', 'verified_profile_visitor_upsell'),
      );
      await expect(space).toBeHidden();
      await card.evaluate((el) =>
        el.setAttribute('data-testid', 'unrelated-promotion'),
      );
      await expect(space).toBeVisible();
      await space.evaluate((el, markup) => {
        el.innerHTML = markup;
      }, markup);
      await expect(card).toBeHidden();
      // The explicit ID also identifies the card before any text or buttons arrive.
      await card.evaluate((el) => {
        el.innerHTML = '<p>Una promoción</p>';
        el.removeAttribute('data-testid');
      });
      await expect(card).toBeVisible();
      await card.evaluate((el) =>
        el.setAttribute('data-testid', 'verified_profile_visitor_upsell'),
      );
      await expect(card).toBeHidden();
      for (const path of [
        '/bob',
        '/bob/with_replies',
        '/bob/media?filter=photo',
      ]) {
        await page.evaluate((path) => history.pushState({}, '', path), path);
        await expect(card).toBeHidden();
      }
      for (const path of ['/home', '/bob/followers']) {
        await page.evaluate((path) => history.pushState({}, '', path), path);
        await expect(card).toBeVisible();
      }
      await page.evaluate(() =>
        history.pushState({}, '', '/bob/media?filter=photo'),
      );
      await expect(card).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(space).toBeVisible();
      await expect(card).toBeVisible();
      await setPreferences(app.settings, { enabled: true });
      await expect(card).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(toggle).not.toBeChecked();
      await expect(card).toBeVisible();
      await expect(space).toBeVisible();
    } finally {
      await app.close();
    }
  });
}
