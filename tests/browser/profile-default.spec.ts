import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { setPreferences } from '../support/layout.ts';
import {
  profileDefaultFixture,
  type ProfileFixtureOptions,
} from '../support/profile-default.ts';

async function setup(
  layout: string,
  preference: string,
  options: ProfileFixtureOptions = {},
) {
  const app = await launchCleanX();
  await setPreferences(app.settings, { profileDefaultPage: preference });
  let documents = 0;
  await app.context.route('https://x.com/**', (route) => {
    if (route.request().resourceType() === 'document') {
      documents++;
    }
    return route.fulfill({
      contentType: 'text/html',
      body: profileDefaultFixture(layout, options),
    });
  });
  const page = await app.context.newPage();
  return { ...app, page, documents: () => documents };
}

for (const layout of ['classic', 'modern']) {
  for (const choice of ['all', 'photos']) {
    test(`${layout}: ${choice} uses native controls without replacing the document`, async () => {
      const app = await setup(layout, choice, {
        pointerMenu: layout === 'modern',
        buttonItems: layout === 'modern',
        routeDelay: 120,
        menuDelay: 150,
      });
      try {
        await app.page.goto('https://x.com/alice');
        const documentId = await app.page
          .locator('html')
          .getAttribute('data-document-id');
        await expect(app.page).toHaveURL(
          'https://x.com/alice/' +
            (choice === 'all' ? 'all' : 'media?filter=photo'),
        );
        await expect(app.page.locator('#content')).toHaveAttribute(
          'data-view',
          choice,
        );
        await expect(app.page.getByRole('menu')).toHaveCount(0);
        expect(app.documents()).toBe(1);
        await expect(app.page.locator('html')).toHaveAttribute(
          'data-document-id',
          documentId!,
        );
        await app.page.locator('#replies-tab').click();
        await expect(app.page).toHaveURL('https://x.com/alice/with_replies');
        await app.page.locator('#posts-tab').click();
        await expect(app.page).toHaveURL('https://x.com/alice');
        await expect(app.page.locator('#content')).toHaveAttribute(
          'data-view',
          'posts',
        );
        await app.page.locator('#media-tab').click();
        await expect(app.page.locator('#media-tab')).toHaveText('Videos');
        await app.page.locator('#media-tab').click();
        await expect(app.page.getByRole('menu')).toBeVisible();
        await app.page
          .getByRole(layout === 'modern' ? 'menuitemradio' : 'menuitem', {
            name: 'Photos',
            exact: true,
          })
          .click();
        await expect(app.page.locator('#content')).toHaveAttribute(
          'data-view',
          'photos',
        );
        await app.page.locator('#media-tab').click();
        await expect(app.page.getByRole('menu')).toBeVisible();
        await app.page.keyboard.press('Escape');
        await app.page.locator('#bob-link').click();
        await expect(app.page).toHaveURL(
          'https://x.com/bob/' +
            (choice === 'all' ? 'all' : 'media?filter=photo'),
        );
        await expect(app.page.locator('#content')).toHaveAttribute(
          'data-view',
          choice,
        );
        expect(app.documents()).toBe(1);
      } finally {
        await app.close();
      }
    });
  }

  test(`${layout}: defaults and explicit tabs stay native; a setting change waits for a new visit`, async () => {
    const app = await setup(layout, 'default');
    try {
      await app.page.goto('https://x.com/alice');
      await setPreferences(app.settings, { profileDefaultPage: 'photos' });
      await expect(
        app.settings.getByRole('radio', { name: 'Photos', exact: true }),
      ).toBeChecked();
      await app.page.waitForTimeout(300);
      await expect(app.page).toHaveURL('https://x.com/alice');
      await app.page.locator('#home-link').click();
      await app.page.locator('#alice-link').click();
      await expect(app.page).toHaveURL(
        'https://x.com/alice/media?filter=photo',
      );
      await app.page.goBack();
      await expect(app.page).toHaveURL('https://x.com/alice/media');
      await app.page.goBack();
      await expect(app.page).toHaveURL('https://x.com/alice');
      await app.page.waitForTimeout(300);
      await expect(app.page.locator('#content')).toHaveAttribute(
        'data-view',
        'posts',
      );
      await app.page.goForward();
      await expect(app.page).toHaveURL('https://x.com/alice/media');
      for (const suffix of [
        '/all',
        '/with_replies',
        '/media',
        '/media?filter=video',
        '/media?filter=photo',
        '?filter=original',
      ]) {
        await app.page.goto('https://x.com/alice' + suffix);
        await app.page.waitForTimeout(200);
        await expect(app.page).toHaveURL('https://x.com/alice' + suffix);
      }
    } finally {
      await app.close();
    }
  });
}

test('delayed tabs and hydration can complete without a document navigation', async () => {
  const app = await setup('modern', 'photos', {
    tabsDelay: 150,
    hydrationDelay: 700,
    pointerMenu: true,
    buttonItems: true,
  });
  try {
    await app.page.goto('https://x.com/alice');
    await expect(app.page.locator('#content')).toHaveAttribute(
      'data-view',
      'photos',
    );
    expect(app.documents()).toBe(1);
  } finally {
    await app.close();
  }
});

for (const hard of ['all', 'media', 'photo'] as const) {
  for (const asyncHard of [false, true]) {
    test(`${asyncHard ? 'asynchronous' : 'synchronous'} ${hard} full-page fallback is blocked`, async () => {
      const app = await setup('modern', hard === 'all' ? 'all' : 'photos', {
        hard,
        asyncHard,
        buttonItems: true,
      });
      try {
        await app.page.goto('https://x.com/alice');
        const documentId = await app.page
          .locator('html')
          .getAttribute('data-document-id');
        await app.page.waitForTimeout(5500);
        await expect(app.page).toHaveURL(
          'https://x.com/alice' + (hard === 'photo' ? '/media' : ''),
        );
        await expect(app.page.getByRole('menu')).toHaveCount(0);
        await expect(app.page.locator('html')).toHaveAttribute(
          'data-document-id',
          documentId!,
        );
        expect(app.documents()).toBe(1);
        await app.page.locator('#home-link').click();
        await expect(app.page).toHaveURL('https://x.com/home');
      } finally {
        await app.close();
      }
    });
  }
}

for (const end of ['timeout', 'pause']) {
  test(`a native fallback arriving after ${end} still cannot reload`, async () => {
    const app = await setup('modern', 'photos', {
      hard: 'photo',
      asyncHard: true,
      hardDelay: end === 'timeout' ? 5500 : 700,
    });
    try {
      await app.page.goto('https://x.com/alice');
      await expect(app.page.locator('html')).toHaveAttribute(
        'data-hard-queued',
        'photo',
      );
      if (end === 'pause') {
        await setPreferences(app.settings, { enabled: false });
      }
      await app.page.waitForTimeout(end === 'timeout' ? 6000 : 1000);
      await expect(app.page).toHaveURL('https://x.com/alice/media');
      expect(app.documents()).toBe(1);
      await expect(app.page.getByRole('menu')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}

test('unrelated menus cannot substitute for the native filter menu', async () => {
  const app = await setup('modern', 'photos', { menuDelay: 500 });
  try {
    await app.page.goto('https://x.com/alice');
    await expect(app.page.locator('#media-tab')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await app.page.evaluate(() => {
      const menu = document.createElement('div');
      menu.id = 'foreign-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-labelledby', 'unrelated-menu');
      menu.innerHTML = '<button role="menuitem">Photos</button>';
      menu.querySelector('button')!.onclick = () => {
        document.documentElement.dataset.foreignClicked = 'true';
      };
      document.body.append(menu);
    });
    await expect(app.page.locator('#content')).toHaveAttribute(
      'data-view',
      'photos',
    );
    await expect(app.page.locator('html')).not.toHaveAttribute(
      'data-foreign-clicked',
      'true',
    );
    await expect(app.page.locator('#foreign-menu')).toBeVisible();
    expect(app.documents()).toBe(1);
  } finally {
    await app.close();
  }
});

test('missing choices time out and close only the menu opened by automation', async () => {
  const app = await setup('modern', 'photos', {
    missingChoice: true,
    pointerMenu: true,
  });
  try {
    await app.page.goto('https://x.com/alice');
    await expect(app.page.getByRole('menu')).toBeVisible();
    await expect(app.page.getByRole('menu')).toHaveCount(0, { timeout: 6500 });
    await app.page.locator('#unrelated-menu').click();
    await expect(app.page.getByRole('menu')).toBeVisible();
    await app.page.waitForTimeout(200);
    await expect(app.page.getByRole('menu')).toBeVisible();
    expect(app.documents()).toBe(1);
  } finally {
    await app.close();
  }
});

for (const cancel of ['input', 'pause', 'reset', 'modal']) {
  test(`${cancel} cancels a pending default without overriding the current page`, async () => {
    const app = await setup('modern', 'photos', { tabsDelay: 700 });
    try {
      await app.page.goto('https://x.com/alice');
      if (cancel === 'input') {
        await app.page.keyboard.press('Escape');
      }
      if (cancel === 'pause') {
        await setPreferences(app.settings, { enabled: false });
      }
      if (cancel === 'reset') {
        await app.settings
          .getByRole('button', { name: 'Reset defaults' })
          .click();
      }
      if (cancel === 'modal') {
        await app.page.evaluate(() => {
          const modal = document.createElement('dialog');
          modal.innerHTML = '<button>Close</button>';
          document.body.append(modal);
          modal.showModal();
        });
      }
      await expect(app.page.locator('#media-tab')).toBeAttached();
      if (cancel === 'modal') {
        await app.page.locator('dialog').evaluate((el) => el.remove());
      }
      if (cancel === 'pause') {
        await setPreferences(app.settings, { enabled: true });
      }
      await app.page.waitForTimeout(350);
      await expect(app.page).toHaveURL('https://x.com/alice');
      expect(app.documents()).toBe(1);
    } finally {
      await app.close();
    }
  });
}

test('the Profile group matches Navigation Labels and synchronizes accessible choices', async () => {
  const app = await launchCleanX();
  try {
    const group = app.settings.getByRole('group', {
      name: 'Default profile page',
    });
    const labels = app.settings.getByRole('group', {
      name: 'Navigation labels',
    });
    await expect(group.locator('.segment span')).toHaveText([
      'Default',
      'Posts All',
      'Photos',
    ]);
    await expect(
      group.getByRole('radio', { name: 'Default', exact: true }),
    ).toBeChecked();
    const style = (element: HTMLElement | SVGElement) => {
      const css = getComputedStyle(element);
      return [css.backgroundColor, css.borderRadius, css.padding, css.gap];
    };
    expect(await group.locator('.segments').evaluate(style)).toEqual(
      await labels.locator('.segments').evaluate(style),
    );
    await group.getByRole('radio', { name: 'Default', exact: true }).focus();
    await app.settings.keyboard.press('ArrowRight');
    await expect(
      group.getByRole('radio', { name: 'Posts All', exact: true }),
    ).toBeChecked();
    await expect(app.settings.locator('#master-description')).toHaveText(
      '1 customization enabled',
    );
    await app.settings.keyboard.press('ArrowRight');
    await expect(
      group.getByRole('radio', { name: 'Photos', exact: true }),
    ).toBeChecked();
    await expect(app.settings.locator('#save-status')).toContainText('Saved');
    await app.settings.reload();
    const popup = await app.context.newPage();
    await popup.goto('chrome-extension://' + app.id + '/popup.html');
    const popupGroup = popup.getByRole('group', {
      name: 'Default profile page',
    });
    await expect(
      popupGroup.getByRole('radio', { name: 'Photos', exact: true }),
    ).toBeChecked();
    await popupGroup
      .getByRole('radio', { name: 'Posts All', exact: true })
      .check();
    await expect(
      group.getByRole('radio', { name: 'Posts All', exact: true }),
    ).toBeChecked();
    await app.settings.setViewportSize({ width: 320, height: 900 });
    expect(
      await group.locator('.segments').evaluate((el) => {
        const widths = [...el.children].map(
          (child) => child.getBoundingClientRect().width,
        );
        return Math.max(...widths) - Math.min(...widths);
      }),
    ).toBeLessThan(1);
    expect(
      await app.settings.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await app.settings.setViewportSize({ width: 900, height: 1000 });
    await group
      .locator('..')
      .screenshot({ path: '.cache/profile-default-profile.png' });
    await labels
      .locator('..')
      .screenshot({ path: '.cache/profile-default-navigation.png' });
    await app.settings.getByRole('button', { name: 'Reset defaults' }).click();
    await expect(
      popupGroup.getByRole('radio', { name: 'Default', exact: true }),
    ).toBeChecked();
    expect(
      await app.settings.evaluate(() =>
        chrome.storage.local.get('cleanx.profileDefaultPage'),
      ),
    ).toEqual({});
  } finally {
    await app.close();
  }
});
