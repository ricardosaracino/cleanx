import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

// Native flex spacers, a separate account branch, and a nested width cap reproduce the
// structures missing from the original fixtures. Both extensions see the same HTML.
export async function layoutFixture(layout: string): Promise<string> {
  const html = await readFile(`tests/fixtures/${layout}.html`, 'utf8');
  return html
    .replace(
      '</head>',
      `<style>
    header[role=banner] { padding: 0; }
    #rail-position { width: 240px; }
    #rail-shell { display: flex; flex-direction: column; justify-content: space-between; height: 100dvh; min-height: 100dvh; overflow-y: auto; }
    #rail-scroll { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 8px; }
    #rail-scroll nav { flex: none; }
    #rail-scroll nav a { min-height: 52px; white-space: nowrap; }
    #rail-scroll h1 { height: 44px; margin: 0; }
    #compose-space { height: 80px; min-height: 80px; margin-block: 12px; padding: 8px; }
    #compose-space a { display: flex; align-items: center; justify-content: center; border-radius: 28px; background: #1d9bf0; color: white; min-height: 52px; padding-inline: 20px; }
    #account-space { margin-top: auto; flex: 0 0 auto; padding: 8px; }
    #account { display: flex; align-items: center; gap: 12px; height: 52px; width: 100%; }
    .x-avatar { display: inline-block; width: 32px; height: 32px; border-radius: 50%; background: #ddd; }
    #grok-dock { position: fixed; bottom: 16px; right: 16px; z-index: 5; }
    #grok-dock button { width: 56px; height: 56px; }
    [data-slot=xds-dock-window]:not([data-closed]) { width: 320px; height: 400px; background: #eee; }
    @media(min-width:1280px) {
      #rail-position { width: calc(72px + var(--x-sidebar-open,1) * 168px); }
      #rail-shell { width: calc(72px + var(--x-sidebar-open,1) * 168px); }
      [data-rail-overflow] { width: 100%; }
    }
    @media(max-width:1279px) {
      header[role=banner], #rail-position, #rail-shell, [data-rail-overflow] { width: 72px; }
      .text-headline2, .nav-text, .account-label { display: none; }
      nav a { overflow: hidden; }
    }
    @media(max-width:987px) { main ~ aside, [data-testid=sidebarColumn] { display: none; } }
  </style></head>`,
    )
    .replace(
      '</body>',
      `<script>
    document.querySelector('#account').addEventListener('click', () => {
      const menu = document.createElement('div'); menu.id = 'account-menu'; menu.setAttribute('role', 'menu');
      menu.innerHTML = '<button role="menuitem">Log out</button>'; document.body.append(menu);
    });
    const mountComposer = () => {
      if (document.querySelector('#composer')) return;
      const dialog = document.createElement('dialog'); dialog.id = 'composer';
      dialog.setAttribute('aria-label', 'Post composer');
      dialog.innerHTML = '<textarea aria-label="Post text"></textarea><button id="close-composer">Close</button>';
      dialog.querySelector('button').addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (history.state?.fixtureComposer) history.back();
      });
      document.body.append(dialog); dialog.showModal();
    };
    document.querySelector('[aria-label="Post"]').addEventListener('click', event => {
      event.preventDefault();
      history.pushState({ fixtureComposer: true }, '', '/compose/post');
      mountComposer();
    });
    addEventListener('popstate', () => {
      if (history.state?.fixtureComposer) mountComposer();
      else document.querySelector('#composer')?.close();
    });
  </script></body>`,
    );
}

// Sanitized version of the reported classic main -> two unmarked wrappers ->
// columns path. The width is on an ancestor, not just the columns' max-width.
export async function nestedClassicFixture(): Promise<string> {
  return (await layoutFixture('classic'))
    .replace(
      '<main role="main">',
      '<main role="main"><div id="native-route-frame"><div id="native-scroll-frame">',
    )
    .replace('</main>', '</div></div></main>')
    .replace(
      '</head>',
      `<style>
        html { scrollbar-gutter:stable; }
        main[role=main] { flex-direction:column;align-items:flex-start;min-width:0; }
        #native-route-frame { display:flex;flex-direction:column;width:min(var(--fixture-route-width,990px),100%); }
        #native-scroll-frame { display:flex;flex-direction:column;width:100%; }
        @media(min-width:1280px) {
          header[role=banner], #rail-position, #rail-shell { width:275px; }
        }
      </style></head>`,
    );
}

export async function setPreferences(
  page: Page,
  patch: Record<string, unknown>,
): Promise<void> {
  await page.evaluate(async (value) => {
    await chrome.storage.local.set(
      Object.fromEntries(
        Object.entries(value).map(([key, val]) => [`cleanx.${key}`, val]),
      ),
    );
  }, patch);
}
