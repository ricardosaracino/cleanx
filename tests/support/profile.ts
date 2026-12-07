import type { Page } from '@playwright/test';

export async function addProfileToolbar(page: Page): Promise<void> {
  await page.evaluate(() => {
    const primary = document.querySelector(
      '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
    )!;
    let toolbar = primary.querySelector<HTMLElement>('.sticky')!;
    if (primary.matches('main') && toolbar.tagName !== 'HEADER') {
      const header = document.createElement('header');
      header.className = toolbar.className;
      toolbar.replaceWith(header);
      toolbar = header;
    }
    // X clips horizontal overflow on its main region. `hidden` also makes
    // overflow-y compute to auto, trapping otherwise sticky descendants.
    primary.closest('main')!.style.overflowX = 'hidden';
    if (primary.matches('main') && !primary.querySelector('#inactive-header')) {
      primary.insertAdjacentHTML(
        'afterbegin',
        '<header data-page-header id="inactive-header" style="display:none"><button aria-label="Back">Back</button></header>',
      );
    } else if (!primary.matches('main')) {
      toolbar.before(document.createComment('native header wrapper'));
    }
    toolbar.id = 'profile-toolbar';
    toolbar.setAttribute('data-page-header', '');
    toolbar.style.cssText =
      'display:flex;align-items:center;gap:12px;min-height:53px;background:white;padding-inline:8px';
    toolbar.innerHTML = `
      <button aria-label="Back" id="profile-back"><svg data-icon="icon-arrow-left"></svg></button>
      <h2 role="heading" style="flex:1;margin:0">Alice</h2>
      <button data-testid="42-follow" id="profile-follow">Follow</button>
      <button aria-label="Profile summary" id="profile-summary"><svg data-icon="icon-logo-grok"></svg></button>
      <button aria-label="Search" id="profile-search"><svg data-icon="icon-search"></svg></button>`;
    document
      .querySelector('#profile-back')!
      .addEventListener('click', () => history.back());
    document
      .querySelector('#profile-follow')!
      .addEventListener('click', (event) => {
        const button = event.currentTarget as HTMLButtonElement;
        button.textContent =
          button.textContent === 'Follow' ? 'Following' : 'Follow';
      });
    document.querySelector<HTMLElement>('#timeline-cap')!.style.minHeight =
      '2400px';
  });
}

export async function addProfileConnections(page: Page): Promise<void> {
  await page.evaluate(() => {
    const profile = document.querySelector('#profile')!;
    profile
      .querySelectorAll(
        'a[href$="/following"], a[href$="/verified_followers"], a[href$="/followers_you_follow"]',
      )
      .forEach((el) => el.remove());
    profile.querySelector('.follow-counts')?.remove();
    profile.insertAdjacentHTML(
      'beforeend',
      `
      <div id="connections" style="display:flex;flex-direction:column;gap:16px;margin-bottom:20px">
        <div id="count-row" style="display:flex;gap:16px;min-height:38px;padding:8px">
          <span><a href="/alice/following" id="following-link"><span>12</span> Following</a></span>
          <span><a href="/alice/verified_followers" id="followers-link"><span>256</span> Followers</a></span>
          <a href="/alice/affiliates" id="affiliates">7 Affiliates</a>
        </div>
        <div id="mutual-frame" style="padding:12px;margin-block:10px;min-height:64px">
          <div><div style="display:flex;gap:8px"><span class="x-avatar" id="mutual-avatar" role="img" aria-label="Mutual follower">A</span><span><a href="/alice/followers_you_follow/?preview=1" id="mutual-link">Followed by someone you know</a></span></div></div>
        </div>
      </div><p id="after-connections">Profile details end</p>`,
    );
    profile
      .querySelector('#bio')!
      .insertAdjacentHTML(
        'beforeend',
        ' <a href="/other/following" id="bio-following">A link in my bio</a>',
      );
    document
      .querySelector('#post')!
      .insertAdjacentHTML(
        'beforeend',
        '<a href="/other/following" id="post-following">A link in a post</a><div class="[--profile-avatar-size:40px]"><a href="/other/following" id="lookalike-profile">A lookalike profile in a post</a></div>',
      );
  });
}
