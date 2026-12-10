import { expect, test } from '@playwright/test';

import { launchCleanX } from '../support/extension.ts';
import { layoutFixture, setPreferences } from '../support/layout.ts';

for (const variant of ['classic', 'modern']) {
  test(`${variant}: the inline reply toolbar stays usable after typing`, async () => {
    const app = await launchCleanX();
    try {
      const html = await layoutFixture(variant);
      await app.context.route('https://x.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      const page = await app.context.newPage();
      await page.setViewportSize({ width: 1920, height: 916 });
      await page.goto('https://x.com/alice/status/123');
      const primary = page.locator(
        variant === 'classic' ? '[data-testid="primaryColumn"]' : 'main',
      );
      await primary.evaluate((column, classic) => {
        const tag = classic ? 'div' : 'form';
        const editorMarkup = classic
          ? '<div role="textbox" aria-label="Reply text" data-testid="tweetTextarea_0" contenteditable="true"></div>'
          : '<textarea aria-label="Reply text"></textarea>';
        column.innerHTML = `
          <div data-testid="cellInnerDiv">
            <article>A post with replies</article>
            <${tag}>
              ${editorMarkup}
              <div style="display:flex">
                <div role="toolbar" style="display:flex;flex:1;min-width:0;overflow:hidden">
                  <button type="button">Media</button>
                  <button type="button">GIF</button>
                  <button type="button">Emoji</button>
                </div>
                <div style="display:flex;align-items:center;flex:none">
                  <div id="counter-box" style="width:20px" hidden></div>
                  <button id="reply" ${classic ? 'data-testid="tweetButtonInline"' : 'data-slot="xds-button"'} type="button" disabled>Reply</button>
                </div>
              </div>
            </${tag}>
            <div style="display:flex;justify-content:center;max-width:300px">
              <div id="thread-spinner" role="status" aria-label="Loading replies" style="width:32px;height:32px"></div>
            </div>
          </div>`;
        const editor = column.querySelector('[aria-label="Reply text"]')!;
        const reply = column.querySelector<HTMLButtonElement>('#reply')!;
        const counter = column.querySelector<HTMLElement>('#counter-box')!;
        editor.addEventListener('input', () => {
          const value =
            editor instanceof HTMLTextAreaElement
              ? editor.value
              : editor.textContent;
          reply.disabled = !value;
          counter.hidden = !value;
          counter.innerHTML = value
            ? `<div role="status">
                 <span role="progressbar" aria-label="Characters used" aria-valuenow="${value.length}"
                   aria-valuemin="0" aria-valuemax="280" style="display:block;width:20px;height:20px"></span>
               </div>`
            : '';
        });
      }, variant === 'classic');

      const editor = primary.getByRole('textbox', { name: 'Reply text' });
      const reply = primary.getByRole('button', { name: 'Reply', exact: true });
      const toolbar = primary.getByRole('toolbar');
      const counter = primary.getByRole('progressbar', {
        name: 'Characters used',
      });
      for (const preferences of [
        { minimalLayout: true, timelineWidth: null },
        { minimalLayout: false, timelineWidth: 800 },
        { minimalLayout: true, timelineWidth: 950 },
      ]) {
        await setPreferences(app.settings, preferences);
        await expect(primary).toHaveCSS(
          'width',
          `${preferences.timelineWidth ?? 600}px`,
        );
        await expect(toolbar).toBeVisible();
        await expect(reply).toBeDisabled();
        for (const character of ['d', 'x']) {
          await editor.press(character);
          await expect(counter).toHaveAttribute('aria-valuenow', '1');
          await expect(reply).toBeEnabled();
          await expect(toolbar).not.toHaveCSS('width', '0px');
          await expect(primary.locator('#counter-box')).toHaveCSS(
            'width',
            '20px',
          );
          for (const name of ['Media', 'GIF', 'Emoji']) {
            await toolbar.getByRole('button', { name, exact: true }).click();
          }
          const centerError = await primary.evaluate((column) => {
            const spinner = column
              .querySelector('#thread-spinner')!
              .getBoundingClientRect();
            const bounds = column.getBoundingClientRect();
            return Math.abs(
              (spinner.left + spinner.right - bounds.left - bounds.right) / 2,
            );
          });
          expect(centerError).toBeLessThanOrEqual(1);
          await editor.fill('');
          await expect(counter).toHaveCount(0);
          await expect(reply).toBeDisabled();
        }
      }
    } finally {
      await app.close();
    }
  });
}
