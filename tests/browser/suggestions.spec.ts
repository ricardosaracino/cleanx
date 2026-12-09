import { expect, type Page, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';
import { closeModal, openModal } from '../support/modals.ts';

function account(variant: string, id: string): string {
  return `<div id="${id}" ${variant === 'classic' ? 'data-testid="UserCell"' : ''}><a href="/bob/?source=profile"><span class="x-avatar">B</span>Bob</a><button id="${id}-follow" aria-label="Follow @bob">Follow</button></div>`;
}

function row(variant: string, id: string, content: string): string {
  const tag = variant === 'classic' ? 'div' : 'li';
  const attribute =
    variant === 'classic' ? 'data-testid="cellInnerDiv"' : 'data-index="1"';
  return `<${tag} id="${id}" ${attribute} class="suggestion-row">${content}</${tag}>`;
}

function card(variant: string, id: string): string {
  return `<div id="${id}"><div><div role="heading" aria-level="2">Follower suggestions</div></div>${account(variant, `${id}-account`)}</div>`;
}

async function fixture(variant: string): Promise<string> {
  const recommendations = `<div id="suggestion-cases">
    <section id="nested-card"><div><div><h2>Who to follow</h2></div></div>${account(variant, 'nested-user')}</section>
    ${card(variant, 'aria-card')}
    <section id="topics-card"><div><h3>Topics to follow</h3></div><a href="/i/flow/topics_selector">Pick topics</a></section>
    <section id="suggested-card"><div><h4>Suggested for you</h4></div>${account(variant, 'suggested-user')}</section>
    <div data-testid="whoToFollow" id="explicit-card">${account(variant, 'explicit-user')}</div>
    <div data-testid="UserRecommendations" id="explicit-recommendations">${account(variant, 'explicit-recommendation-user')}</div>
    <section aria-labelledby="accessible-list-profile"><span hidden id="accessible-list-profile">Accounts</span><div id="reference-carousel" aria-label="Accounts Carousel">${account(variant, 'carousel-user')}</div></section>
    <div id="split-rows">
      ${row(variant, 'split-heading', '<div><h2>Who to follow</h2></div>')}
      ${row(variant, 'split-a', account(variant, 'split-user-a'))}
      ${row(variant, 'split-b', account(variant, 'split-user-b'))}
      ${row(variant, 'split-footer', '<a href="/i/connect_people/?user_id=123">Show more</a>')}
      ${row(variant, 'after-suggestions', '<article>A normal post after the suggestions</article>')}
      ${row(variant, 'unrelated-account', account(variant, 'unrelated-user'))}
    </div>
    ${row(variant, 'virtual-card', `<div><section id="virtual-inner"><h2>You might like</h2>${account(variant, 'virtual-user')}</section></div>`)}
    <div id="late-root"></div>
  </div>`;
  return (await layoutFixture(variant)).replace(
    '</body>',
    `<style>.suggestion-row { box-sizing:border-box; min-height:70px; margin-block:6px; padding:12px; list-style:none; } #suggestion-cases > section, #aria-card { padding:12px; }</style>
    <script>
      document.querySelector('#timeline-cap').insertAdjacentHTML('beforeend', ${JSON.stringify(recommendations)});
      document.querySelector('[data-testid="sidebarColumn"], main ~ aside').insertAdjacentHTML('beforeend', ${JSON.stringify(card(variant, 'sidebar-card'))});
      document.querySelector('#aria-card-account-follow').addEventListener('click', event => { event.currentTarget.textContent = 'Following'; });
    </script></body>`,
  );
}

async function navigate(page: Page, pathname: string): Promise<void> {
  await page.evaluate((path) => history.pushState({}, '', path), pathname);
}

const collapsedRows = [
  'split-heading',
  'split-a',
  'split-b',
  'split-footer',
  'virtual-card',
];
const hiddenCards = [
  'suggestion',
  'nested-card',
  'aria-card',
  'topics-card',
  'suggested-card',
  'explicit-card',
  'explicit-recommendations',
  'reference-carousel',
];

for (const variant of ['classic', 'modern']) {
  test(`${variant}: profile suggestion cards and rows hide completely and restore native controls`, async () => {
    const app = await launchCleanX();
    try {
      const html = await fixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      const original = await page.locator('#suggestion-cases').innerHTML();
      const switchControl = app.settings.getByRole('switch', {
        name: 'Follow suggestions',
        exact: true,
      });
      await expect(switchControl).not.toBeChecked();
      await expect(page.locator('#aria-card')).toBeVisible();
      await switchControl.check();
      for (const minimalLayout of [false, true]) {
        await setPreferences(app.settings, { minimalLayout });
        for (const id of [...hiddenCards, ...collapsedRows, 'sidebar-card']) {
          await expect(page.locator(`#${id}`)).toBeHidden();
        }
        for (const id of collapsedRows) {
          await expect(page.locator(`#${id}`)).toHaveCSS('height', '1px');
          await expect(page.locator(`#${id}`)).toHaveCSS('margin-top', '0px');
        }
        await expect(page.locator('#nested-card')).toHaveCSS('display', 'none');
        for (const id of [
          'post',
          'profile',
          'after-suggestions',
          'unrelated-account',
        ]) {
          await expect(page.locator(`#${id}`)).toBeVisible();
        }
      }
      await setPreferences(app.settings, { minimalLayout: false });
      await switchControl.uncheck();
      await expect(page.locator('#suggestion-cases')).toHaveJSProperty(
        'innerHTML',
        original,
      );
      await expect(page.locator('#sidebar-card')).toBeVisible();
      await switchControl.check();
      await expect(page.locator('#aria-card')).toBeHidden();
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#suggestion-cases')).toHaveJSProperty(
        'innerHTML',
        original,
      );
      await setPreferences(app.settings, { enabled: true });
      await expect(page.locator('#aria-card')).toBeHidden();
      await app.settings
        .getByRole('button', { name: 'Reset defaults' })
        .click();
      await expect(page.locator('#suggestion-cases')).toHaveJSProperty(
        'innerHTML',
        original,
      );
      await expect(page.locator('#split-a')).toHaveCSS('min-height', '70px');
      await page.locator('#aria-card-account-follow').click();
      await expect(page.locator('#aria-card-account-follow')).toHaveText(
        'Following',
      );
    } finally {
      await app.close();
    }
  });

  test(`${variant}: delayed headings, replacement cards, and recycled suggestion rows reconcile`, async () => {
    const app = await launchCleanX();
    try {
      const html = await fixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, { hideSuggestions: true });
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      await expect(page.locator('#aria-card')).toBeHidden();
      await page.locator('#late-root').evaluate(
        (root, html) => {
          root.innerHTML = html;
          root.querySelector('[role="heading"]')!.textContent = 'Loading';
        },
        card(variant, 'late-card'),
      );
      await expect(page.locator('#late-card')).toBeVisible();
      await page.locator('#late-card [role="heading"]').evaluate((heading) => {
        heading.firstChild!.textContent = '  fOlLoWeR   suggestions  ';
      });
      await expect(page.locator('#late-card')).toBeHidden();
      await page.locator('#late-root').evaluate(
        (root, html) => {
          root.innerHTML = html;
        },
        card(variant, 'replacement-card'),
      );
      await expect(page.locator('#replacement-card')).toBeHidden();
      await page.locator('#split-a').evaluate((row) => {
        row.innerHTML =
          '<article id="recycled-post">A newly loaded post</article>';
      });
      for (const id of [
        'recycled-post',
        'split-heading',
        'split-b',
        'split-footer',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
      }
      await expect(page.locator('#split-a')).not.toHaveAttribute(
        'data-cleanx-collapsed-suggestion',
      );
      await page.locator('#split-a').evaluate(
        (row, html) => {
          row.innerHTML = html;
        },
        account(variant, 'recycled-user'),
      );
      await expect(page.locator('#split-a')).toBeHidden();
      const attribute = variant === 'classic' ? 'data-testid' : 'data-index';
      await page.locator('#virtual-card').evaluate((row, attribute) => {
        row.removeAttribute(attribute);
      }, attribute);
      await expect(page.locator('#virtual-card')).not.toHaveAttribute(
        'data-cleanx-collapsed-suggestion',
      );
      await expect(page.locator('#virtual-inner')).toBeHidden();
      await page.locator('#virtual-card').evaluate((row, attribute) => {
        row.setAttribute(
          attribute,
          attribute === 'data-index' ? '8' : 'cellInnerDiv',
        );
      }, attribute);
      await expect(page.locator('#virtual-card')).toHaveCSS('height', '1px');
      // Recycled footer links must stop matching when they become unrelated.
      await page.locator('#split-footer a').evaluate((link) => {
        link.setAttribute('href', '/help');
      });
      await expect(page.locator('#split-footer')).toBeVisible();
      await expect(page.locator('#split-b')).toBeHidden();
      await setPreferences(app.settings, { hideSuggestions: false });
      await expect(
        page.locator('[data-cleanx-collapsed-suggestion]'),
      ).toHaveCount(0);
      await expect(page.locator('#replacement-card')).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test(`${variant}: profile/Home routing preserves directories, search, and modal contents`, async () => {
    const app = await launchCleanX();
    try {
      const html = await fixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, { hideSuggestions: true });
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      for (const path of [
        '/alice/followers',
        '/alice/following',
        '/alice/verified_followers',
        '/alice/followers_you_follow',
        '/search?q=bob&f=user',
        '/i/lists/123',
      ]) {
        await navigate(page, path);
        await expect(page.locator('#aria-card')).toBeVisible();
        await expect(page.locator('#split-a')).toBeVisible();
        await expect(page.locator('#reference-carousel')).toBeVisible();
        await expect(page.locator('#sidebar-card')).toBeHidden();
      }
      for (const path of [
        '/home',
        '/bob',
        '/bob/all',
        '/bob/media',
        '/bob/with_replies',
      ]) {
        await navigate(page, path);
        await expect(page.locator('#aria-card')).toBeHidden();
        await expect(page.locator('#split-a')).toBeHidden();
      }
      await openModal(page, '/compose/post', 'url-first');
      await page.locator('#test-modal').evaluate(
        (modal, html) => {
          modal.insertAdjacentHTML('beforeend', html);
        },
        card(variant, 'modal-suggestions'),
      );
      await expect(page.locator('#modal-suggestions')).toBeVisible();
      await expect(page.locator('#aria-card')).toBeHidden();
      await closeModal(page, '/bob/with_replies', 'dom-first');
      await expect(page.locator('#aria-card')).toBeHidden();
    } finally {
      await app.close();
    }
  });

  test(`${variant}: suggestion lookalikes and unrelated modules remain visible`, async () => {
    const app = await launchCleanX();
    try {
      const html = await fixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/alice');
      const protectedCases = [
        ['post-lookalike', 'article', ''],
        ['tweet-lookalike', 'div', 'data-testid="tweet"'],
        ['hover-lookalike', 'div', 'data-slot="xds-hover-card-content"'],
        ['popover-lookalike', 'div', 'data-slot="xds-popover-surface"'],
        ['tooltip-lookalike', 'div', 'role="tooltip"'],
        ['form-lookalike', 'form', ''],
        ['editor-lookalike', 'div', 'contenteditable="true"'],
        ['menu-lookalike', 'div', 'role="menu"'],
        ['dialog-lookalike', 'dialog', 'open'],
        ['bio-lookalike', 'div', 'data-testid="UserDescription"'],
      ];
      const lookalikes = protectedCases
        .map(
          ([id, tag, attributes]) =>
            `<${tag} ${attributes}><section id="${id}" data-testid="UserRecommendations"><h2>Who to follow</h2>${account(variant, `${id}-user`)}</section></${tag}>`,
        )
        .join('');
      const otherCases = `
        <div id="plain-text"><p>Follower suggestions</p>${account(variant, 'plain-user')}</div>
        <div id="mixed-content"><h2>Who to follow</h2>${account(variant, 'mixed-user')}<h2>Other content</h2><p>Keep this content</p></div>
        <div id="mixed-post"><h2>Who to follow</h2>${account(variant, 'mixed-post-user')}<article>Keep this post</article></div>
        <section aria-labelledby="accessible-list-media"><h2 id="accessible-list-media">Photos</h2><div id="media-carousel" aria-label="Media Carousel"><button>Next photo</button></div></section>
        <div aria-label="Lists timeline"><section aria-labelledby="accessible-list-lists"><h2 id="accessible-list-lists">Who to follow</h2><div id="list-carousel" aria-label="Accounts Carousel">${account(variant, 'list-user')}</div></section></div>
        <div id="foreign-card"><h2>Who to follow</h2><a href="https://example.org/bob"><span class="x-avatar">B</span>Bob</a><button>Follow</button></div>
        <div id="interrupted-module">
          ${row(variant, 'interrupted-heading', '<h2>Who to follow</h2>')}
          ${row(variant, 'interrupted-post', '<article>Do not cross this post</article>')}
          ${row(variant, 'interrupted-user', account(variant, 'interrupted-account'))}
        </div>`;
      await page.locator('#timeline-cap').evaluate((root, html) => {
        root.insertAdjacentHTML('beforeend', html);
      }, lookalikes + otherCases);
      await setPreferences(app.settings, { hideSuggestions: true });
      await expect(page.locator('#aria-card')).toBeHidden();
      for (const id of [
        ...protectedCases.map(([id]) => id),
        'plain-text',
        'mixed-content',
        'mixed-post',
        'media-carousel',
        'list-carousel',
        'foreign-card',
        'interrupted-heading',
        'interrupted-user',
        'profile',
        'post',
      ]) {
        await expect(page.locator(`#${id}`)).toBeVisible();
        await expect(page.locator(`#${id}`)).not.toHaveAttribute(
          'data-cleanx-hidden',
        );
      }
    } finally {
      await app.close();
    }
  });
}
