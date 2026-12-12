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
            'aside, [data-testid="sidebarColumn"]',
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
}
