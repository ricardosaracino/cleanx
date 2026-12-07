import type { Page } from '@playwright/test';

export async function addNavigationCases(page: Page): Promise<void> {
  await page.evaluate(() => {
    const nav = document.querySelector('nav')!;
    nav.insertAdjacentHTML(
      'beforeend',
      `
      <button id="nav-chat"><span><svg data-icon="icon-chat" aria-hidden="true"></svg><span id="chat-label">Chat</span></span></button>
      <div role="button" tabindex="0" aria-haspopup="menu" id="nav-more"><span><svg data-icon="icon-more" aria-hidden="true"></svg><span id="more-label">More</span></span></div>
      <a href="/alice" id="nav-profile"><svg data-icon="icon-person" aria-hidden="true"></svg><span id="profile-label">Profile</span></a>
    `,
    );
    // Some rollouts place More beside the nav rather than inside it.
    nav.after(document.querySelector('#nav-more')!);
    document.querySelector('#account')!.innerHTML =
      '<span class="x-avatar" role="img" aria-label="Alice avatar">A</span><span id="account-copy"><span>Alice</span><span>@alice</span></span><svg id="account-indicator" data-icon="icon-more" aria-hidden="true"></svg>';
    document.querySelector('#nav-more')!.addEventListener('click', () => {
      const menu = document.createElement('div');
      menu.setAttribute('role', 'menu');
      menu.innerHTML = '<button role="menuitem">Settings and privacy</button>';
      document.body.append(menu);
    });
  });
}

export async function renderContentPage(
  page: Page,
  path: string,
): Promise<void> {
  await page.evaluate((pathname) => {
    history.pushState({}, '', pathname);
    const primary = document.querySelector(
      '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
    )!;
    const profile = /^\/alice(?:\/(?:media|with_replies))?$/.test(pathname);
    primary.innerHTML = `
      <div id="page-shell" style="max-width:600px;width:100%;margin-inline:auto">
        <header data-page-header id="page-header" style="max-width:600px;width:100%"><h1>${profile ? 'Alice' : 'Content page'}</h1></header>
        ${profile ? '<div id="profile-shell" style="max-width:600px;width:100%"><div data-testid="profile-header" class="profile-header [--profile-avatar-size:40px]"><div class="x-avatar" style="width:40px;height:40px">A</div><p>A profile description</p></div></div>' : ''}
        <nav role="tablist" id="page-tabs" style="max-width:600px;width:100%"><button role="tab">All</button><button role="tab">Other</button></nav>
        <section role="feed" id="page-feed" style="max-width:600px;width:100%;margin-inline:auto">
          <div data-testid="cellInnerDiv" id="content-row" style="max-width:600px;width:100%">
            <article><p>A post or notification</p><div id="component-card" style="max-width:300px;width:100%">A deliberately narrow card</div><img id="post-media" alt="Example" width="160" height="90" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'%3E%3Crect width='160' height='90' fill='lightblue'/%3E%3C/svg%3E"></article>
          </div>
        </section>
      </div>`;
    if (!document.querySelector('#width-dialog')) {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div role="dialog" id="width-dialog" style="position:fixed;inset:10px 10px auto auto;width:280px;max-width:280px"><div style="max-width:260px">An unrelated dialog</div></div>',
      );
    }
  }, path);
}
