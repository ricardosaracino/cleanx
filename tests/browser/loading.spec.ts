import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import {
  layoutFixture,
  nestedClassicFixture,
  setPreferences,
} from '../support/layout.ts';
import { renderContentPage } from '../support/rollouts.ts';

for (const nested of [false, true]) {
  test(`classic: ${nested ? 'nested' : 'direct'} profile loader works before primaryColumn exists`, async () => {
    const app = await launchCleanX();
    try {
      const loader =
        '<div id="route-status" role="status" style="width:32px;height:32px;flex:none"><svg id="route-spinner" role="progressbar" style="width:32px;height:32px;animation:route-spin 1s linear infinite" viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" stroke="blue" fill="none"></circle></svg></div>';
      const loadingPage = nested
        ? `<div id="native-route-frame"><div id="native-scroll-frame"><div id="route-loading-row" style="display:flex;justify-content:center;width:600px;max-width:600px;padding-block:24px">${loader}</div></div></div>`
        : loader;
      const html = (await nestedClassicFixture())
        .replace(
          /<main role="main">[\s\S]*?<\/main>/,
          `<main role="main">${loadingPage}</main>`,
        )
        .replace(
          '</head>',
          '<style>@keyframes route-spin {to {transform:rotate(360deg)}} main[role=main]{min-height:600px;justify-content:center}</style></head>',
        );
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 950,
      });
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1357, height: 916 });
      await page.goto('https://x.com/alice');
      await expect(page.locator('html')).toHaveAttribute(
        'data-cleanx-route',
        /profile/,
      );
      await expect(page.locator('[data-testid="primaryColumn"]')).toHaveCount(
        0,
      );
      await expect(page.locator('main')).toHaveCSS('display', 'flex');

      const samples = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        const main = document.querySelector('main')!;
        const status = document.querySelector('#route-status')!;
        const glyph = document.querySelector('#route-spinner')!;
        const style =
          document.querySelector<HTMLStyleElement>('#cleanx-styles')!;
        const sheet = style.sheet;
        const css = style.textContent;
        const animation = glyph.getAnimations()[0]!;
        const sample = (stage: string, boundary: Element = main) => {
          const box = status.getBoundingClientRect();
          const bounds = boundary.getBoundingClientRect();
          return {
            stage,
            centerError: Math.abs(
              box.left + box.width / 2 - bounds.left - bounds.width / 2,
            ),
            width: box.width,
            height: box.height,
            running: glyph.getAnimations()[0]?.playState === 'running',
          };
        };
        const result = [sample('cold load without primary')];
        // A replacement wrapper tree must work without any retained markers.
        const outer = document.createElement('div');
        outer.id = 'replacement-route';
        outer.style.cssText = 'display:flex;flex-direction:column;width:990px';
        outer.innerHTML =
          '<div id="replacement-scroll" style="display:flex;flex-direction:column;width:100%"><div id="replacement-loading" style="display:flex;justify-content:center;max-width:600px;width:600px;padding-block:24px"></div></div>';
        outer.querySelector('#replacement-loading')!.append(status);
        const detached = [...main.children];
        main.replaceChildren(outer);
        history.pushState({}, '', '/bob');
        await frame();
        result.push(sample('first replacement frame without primary'));
        const animationAfterReplacement = glyph.getAnimations()[0];
        await frame();
        result.push(sample('stable loader'));
        const stableAnimation =
          glyph.getAnimations()[0] === animationAfterReplacement;

        // Empty retained wrappers must not shrink back to the native cap while
        // X replaces its loading content with the final column.
        status.remove();
        await frame();
        const retainedWidth = outer.getBoundingClientRect().width;
        const mainWidth = main.getBoundingClientRect().width;
        const primary = document.createElement('div');
        primary.setAttribute('data-testid', 'primaryColumn');
        primary.innerHTML =
          '<div id="mounted-loading" style="width:600px;max-width:600px;display:flex;justify-content:center;padding-block:24px"></div>';
        primary.firstElementChild!.append(status);
        const columns = document.createElement('div');
        columns.style.cssText = 'display:flex;justify-content:space-between';
        columns.append(primary);
        outer.querySelector('#replacement-scroll')!.replaceChildren(columns);
        await frame();
        result.push(sample('first primary frame', primary));
        primary.insertAdjacentHTML(
          'afterbegin',
          '<div data-page-header><h2>Profile</h2></div>',
        );
        primary.insertAdjacentHTML(
          'beforeend',
          '<section role="feed"><article>A loaded post</article></section>',
        );
        await frame();
        result.push(sample('header and content frame', primary));

        return {
          result,
          retainedWidth,
          mainWidth,
          stableAnimation,
          initialAnimation: !!animation,
          stableStyles: style.sheet === sheet && style.textContent === css,
          detachedCleaned: detached.every(
            (el) =>
              !el.hasAttribute('data-cleanx-classic-wrapper') &&
              !el.querySelector('[data-cleanx-classic-wrapper]'),
          ),
        };
      });
      for (const sample of samples.result) {
        expect(sample.centerError, sample.stage).toBeLessThanOrEqual(1);
        expect(sample.width, sample.stage).toBe(32);
        expect(sample.height, sample.stage).toBe(32);
        expect(sample.running, sample.stage).toBe(true);
      }
      expect(samples.retainedWidth).toBe(samples.mainWidth);
      expect(samples.initialAnimation).toBe(true);
      expect(samples.stableAnimation).toBe(true);
      expect(samples.stableStyles).toBe(true);
      expect(samples.detachedCleaned).toBe(true);

      // Component indicators outside primaryColumn must not be mistaken for
      // route loading paths while the real column is absent.
      await page.evaluate(() => {
        const main = document.querySelector('main')!;
        main.innerHTML =
          '<article><div class="isolated-cap" style="width:74px;max-width:74px"><div role="status"></div></div></article><div data-testid="sidebarColumn"><div class="isolated-cap" style="width:74px;max-width:74px"><div role="status"></div></div></div><div role="dialog"><div class="isolated-cap" style="width:74px;max-width:74px"><div role="progressbar"></div></div></div>';
      });
      await expect(page.locator('[data-cleanx-classic-wrapper]')).toHaveCount(
        0,
      );
      for (const cap of await page.locator('.isolated-cap').all()) {
        // The collapsed sidebar can shrink its flex children to zero, but
        // loader discovery must never remove the component's own width cap.
        await expect(cap).toHaveCSS('max-width', '74px');
      }
      await setPreferences(app.settings, { enabled: false });
      // Newer Chromium serializes this native flex-start value as flow-start.
      await expect(page.locator('main')).toHaveCSS(
        'align-items',
        /^(flex|flow)-start$/,
      );
    } finally {
      await app.close();
    }
  });
}

for (const variant of ['classic', 'modern']) {
  test(`${variant}: capped columns paint the full timeline at desktop widths`, async () => {
    const app = await launchCleanX();
    try {
      const html = (
        await (variant === 'classic'
          ? nestedClassicFixture()
          : layoutFixture(variant))
      ).replace(
        '</head>',
        '<style>main[role="main"] > div, .frame > .columns { max-width:1050px }</style></head>',
      );
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, { minimalLayout: true });
      for (const viewportWidth of [1832, 1920]) {
        await page.setViewportSize({ width: viewportWidth, height: 916 });
        for (const path of ['/alice', '/notifications']) {
          await renderContentPage(page, path);
          for (const width of [600, 800, 1000]) {
            await setPreferences(app.settings, { timelineWidth: width });
            await expect(page.locator('#content-row')).toHaveCSS(
              'width',
              `${width - 2}px`,
            );
            // A bounding box can have the requested width while an ancestor
            // clips its painted right edge. Check what receives a real pointer.
            expect(
              await page.locator('#content-row').evaluate((el) => {
                const rect = el.getBoundingClientRect();
                return el.contains(
                  document.elementFromPoint(
                    rect.right - 4,
                    rect.top + rect.height / 2,
                  ),
                );
              }),
              `${path}, ${width}px column in ${viewportWidth}px viewport`,
            ).toBe(true);
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true);
          }
        }
      }
      await setPreferences(app.settings, { enabled: false });
      await expect(
        page.locator('main[role="main"] > div, .frame > .columns'),
      ).toHaveCSS('max-width', '1050px');
    } finally {
      await app.close();
    }
  });

  test(`${variant}: page loaders stay centered through staged content mounts`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/home');
      await setPreferences(app.settings, {
        minimalLayout: true,
        timelineWidth: 800,
      });
      await expect(page.locator('[data-cleanx-primary]')).toHaveCSS(
        'width',
        '800px',
      );
      await page.addStyleTag({
        content:
          '@keyframes fixture-spin { to { transform:rotate(360deg) } } .fixture-spinner { width:32px;height:32px;animation:fixture-spin 1s linear infinite }',
      });
      const result = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        const style =
          document.querySelector<HTMLStyleElement>('#cleanx-styles')!;
        const sheet = style.sheet;
        const css = style.textContent;
        let primary = document.querySelector('[data-cleanx-primary]')!;
        const samples = [];
        for (const path of ['/alice', '/notifications', '/home']) {
          history.pushState({}, '', path);
          const next = primary.cloneNode(false) as Element;
          for (const name of next.getAttributeNames()) {
            if (name.startsWith('data-cleanx-')) {
              next.removeAttribute(name);
            }
          }
          const parent = primary.parentElement!;
          primary.remove();
          await frame();
          next.innerHTML =
            '<div id="loading-cap" style="max-width:600px;width:100%"><div id="loading-row" style="display:flex;justify-content:center;padding-block:24px"><div role="status" aria-label="Loading" id="loader-box" style="width:32px;height:32px;flex:none"><svg role="progressbar" class="fixture-spinner" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" stroke="blue" fill="none"></circle></svg></div></div></div>';
          parent.prepend(next);
          primary = next;
          await frame();
          const glyph = primary.querySelector('.fixture-spinner')!;
          const animation = glyph.getAnimations()[0];
          if (!animation) {
            throw new Error('The native spinner animation did not start');
          }
          const sample = (stage: string) => {
            const box = primary.querySelector('#loader-box')!;
            const rect = box.getBoundingClientRect();
            const column = primary.getBoundingClientRect();
            return {
              path,
              stage,
              center: rect.left + rect.width / 2,
              columnCenter: column.left + column.width / 2,
              width: rect.width,
              height: rect.height,
              glyphWidth: getComputedStyle(glyph).width,
              sameAnimation: glyph.getAnimations()[0] === animation,
              animationTime: Number(animation.currentTime),
              animationState: animation.playState,
            };
          };
          samples.push(sample('loader-only first frame'));
          primary.insertAdjacentHTML(
            'afterbegin',
            '<header data-page-header><h2>Page title</h2></header>',
          );
          await frame();
          samples.push(sample('header first frame'));
          primary
            .querySelector('#loading-cap')!
            .insertAdjacentHTML(
              'beforeend',
              '<section role="feed"><article>A loaded post</article></section>',
            );
          await frame();
          samples.push(sample('content first frame'));
        }
        return {
          samples,
          stableStyles: style.sheet === sheet && style.textContent === css,
        };
      });
      for (const sample of result.samples) {
        expect(
          Math.abs(sample.center - sample.columnCenter),
          `${sample.path}: ${sample.stage}`,
        ).toBeLessThanOrEqual(1);
        expect(sample.center).toBe(960);
        expect(sample.width).toBe(32);
        expect(sample.height).toBe(32);
        expect(sample.glyphWidth).toBe('32px');
        expect(sample.sameAnimation).toBe(true);
        expect(sample.animationState).toBe('running');
      }
      for (let i = 0; i < result.samples.length; i += 3) {
        expect(result.samples[i + 2]!.animationTime).toBeGreaterThanOrEqual(
          result.samples[i]!.animationTime,
        );
      }
      expect(result.stableStyles).toBe(true);
      // Component loaders cannot cause their fixed-size card/media/button
      // wrappers to expand, even when those components sit outside an article.
      await page.evaluate(() => {
        const primary = document.querySelector('[data-cleanx-primary]')!;
        for (const attributes of [
          'role="dialog"',
          'data-testid="videoPlayer"',
          'data-testid="tweetPhoto"',
          'data-testid="card.wrapper"',
        ]) {
          primary.insertAdjacentHTML(
            'beforeend',
            `<div ${attributes}><div class="component-loading-cap" style="width:74px;max-width:74px"><div role="status" style="width:24px;height:24px">Loading</div></div></div>`,
          );
        }
        primary.insertAdjacentHTML(
          'beforeend',
          '<article><div class="component-loading-cap" style="width:74px;max-width:74px"><div role="progressbar"></div></div></article><button><span class="component-loading-cap" style="display:inline-block;width:74px;max-width:74px"><span role="status">Loading</span></span></button>',
        );
      });
      for (const cap of await page.locator('.component-loading-cap').all()) {
        await expect(cap).toHaveCSS('width', '74px');
        await expect(cap).not.toHaveAttribute('data-cleanx-content-width');
      }
      await setPreferences(app.settings, { enabled: false });
      await expect(page.locator('#loading-cap')).toHaveCSS(
        'max-width',
        '600px',
      );
      await expect(page.locator('#loader-box')).toHaveCSS('width', '32px');
      await expect(page.locator('[data-cleanx-content-width]')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}
