import type { Settings } from '../shared/settings.ts';
import { contentWidthTargets } from './content-width.ts';
import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import { hideNumericText } from './profile.ts';
import {
  allowsMinimalLayout,
  isHome,
  primaryColumn,
  queryAll,
  selectors,
} from './selectors.ts';

function isTrends(section: Element): boolean {
  return (
    !!section.querySelector(
      '[data-testid="trend"], a[href^="/explore/tabs/trending"], a[href^="/i/trending/"]',
    ) ||
    /^(Trends for you|What’s happening|What's happening|Trending)$/i.test(
      section.querySelector('h2')?.textContent?.trim() ?? '',
    )
  );
}

const nonStatistics =
  '[data-testid="tweetText"], .whitespace-pre-wrap, [data-testid="UserDescription"], [data-profile-bio], [data-testid="UserProfileHeader_Items"], p, blockquote, nav, [role="dialog"], [role="menu"], form, [contenteditable="true"]';

function statisticKind(link: Element): string | null {
  try {
    const url = new URL(link.getAttribute('href') ?? '', location.origin);
    if (url.origin !== location.origin) {
      return null;
    }
    return (
      /^\/[\w]{1,15}\/status\/\d+\/(likes|retweets(?:\/with_comments)?|quotes|analytics)\/?$/.exec(
        url.pathname,
      )?.[1] ?? null
    );
  } catch {
    return null;
  }
}

function statisticTargets(
  primary: Element,
  settings: Settings,
  targets: Targets,
): void {
  for (const link of queryAll(primary, 'a[href*="/status/"]')) {
    if (link.closest(nonStatistics)) {
      continue;
    }
    const kind = statisticKind(link);
    if (
      (settings.hideLikeCount && kind === 'likes') ||
      (settings.hideRepostCount &&
        (kind === 'retweets' ||
          kind === 'retweets/with_comments' ||
          kind === 'quotes'))
    ) {
      mark(targets, link);
    }
  }
}

function viewCountTargets(document: Document, targets: Targets): void {
  for (const action of queryAll(
    document,
    '[data-engagement-action="analytics"], [data-engagement-action="views"], [role="group"] > [data-engagement-action="generic"], [role="group"] a[href*="/analytics"]',
  )) {
    if (action.closest(nonStatistics)) {
      continue;
    }
    if (
      action.matches('[data-engagement-action="generic"]') &&
      !action.querySelector(
        '[aria-label="View count" i], svg[data-icon="icon-bar-chart"], svg use[href="#icon-bar-chart"]',
      )
    ) {
      continue;
    }
    if (action.matches('a')) {
      if (statisticKind(action) !== 'analytics') {
        continue;
      }
      // Modern X wraps the analytics link in a flex item. Collapse that item
      // only when it contains no other action, so it cannot leave an empty gap.
      const parent = action.parentElement;
      if (
        parent?.matches('div') &&
        parent.parentElement?.matches('[role="group"]') &&
        parent.querySelectorAll('a, button, [role="button"], [role="link"]')
          .length === 1
      ) {
        mark(targets, parent);
        continue;
      }
    }
    mark(targets, action);
  }
}

function homeTabRow(tablist: Element, primary: Element): Element {
  const horizontal = tablist.closest('[data-orientation="horizontal"]');
  if (
    horizontal &&
    primary.contains(horizontal) &&
    horizontal.closest('header, [data-page-header]')
  ) {
    return horizontal;
  }
  if (tablist.matches('[data-testid="ScrollSnap-List"]')) {
    const row = tablist.closest('nav[role="navigation"]')?.parentElement
      ?.parentElement;
    if (
      row?.matches('div') &&
      row !== primary &&
      primary.contains(row) &&
      !row.querySelector('h1, h2, [role="heading"], [data-testid="TopNavBar"]')
    ) {
      return row;
    }
  }
  return tablist;
}

export function timelineTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
  page: PageContext,
): void {
  const primary = primaryColumn(document);
  const home = isHome(page.pathname);
  const layoutAllowed = allowsMinimalLayout(page.pathname);
  if (primary) {
    contentWidthTargets(primary, settings, targets, page);
    if (
      (settings.minimalLayout || settings.hideTimelineBorders) &&
      layoutAllowed
    ) {
      mark(targets, primary, 'primary');
      mark(
        targets,
        primary.closest('div[class*="--x-main-column-width:"]'),
        'frame',
      );
    }
    if (settings.minimalLayout && layoutAllowed) {
      mark(
        targets,
        primary.matches('main')
          ? primary.parentElement
          : primary.closest('main'),
        'layout',
      );
      mark(
        targets,
        primary.matches('main')
          ? primary.closest('div[class*="sm:grid-cols-"]')
          : primary.parentElement,
        'columns',
      );
    }
    if (settings.hideTimelineTabs && home) {
      queryAll(primary, '[role="tablist"]')
        .filter(
          (el) => !el.closest('article, [role="dialog"], [role="menu"], form'),
        )
        .forEach((el) => mark(targets, homeTabRow(el, primary)));
    }
    if (settings.hidePostBorders) {
      queryAll(primary, selectors.posts).forEach((el) =>
        mark(targets, el, 'post'),
      );
      queryAll(primary, 'li[data-index] > *')
        .filter(
          (el) =>
            !el.closest('article, [role="dialog"], [role="menu"]') &&
            !!el.querySelector(selectors.posts),
        )
        .forEach((el) => mark(targets, el, 'post'));
      queryAll(
        primary,
        'section [role="separator"], section > div > div.border-b, [data-testid="cellInnerDiv"] > div[style*="border-bottom"]',
      )
        .filter((el) => !el.closest('article'))
        .forEach((el) => mark(targets, el, 'post-separator'));
    }
    if (settings.hideLikeCount || settings.hideRepostCount) {
      statisticTargets(primary, settings, targets);
    }
  }

  for (const sidebar of queryAll(document, selectors.sidebar)) {
    if (sidebar.closest('dialog, [role="dialog"], [role="menu"]')) {
      continue;
    }
    const search = sidebar.querySelector(selectors.sidebarSearch);
    if (settings.hideSearch) {
      mark(targets, search);
    }
    if (settings.transparentSearch) {
      mark(targets, search, 'search');
    }
    if (settings.minimalLayout && layoutAllowed) {
      mark(targets, sidebar, 'sidebar');
      if (!settings.hideSearch) {
        mark(targets, search, 'float-search');
      }
      if (settings.trendsOnHome && home && !settings.hideTrends) {
        queryAll(sidebar, 'section')
          .filter(isTrends)
          .forEach((el) => mark(targets, el, 'float-trends'));
      }
    }
    if (settings.hideTrends) {
      queryAll(sidebar, 'section')
        .filter(isTrends)
        .forEach((el) => mark(targets, el));
    }
  }
  if (settings.hideTrends) {
    queryAll(document, '[data-testid="trend"]').forEach((el) =>
      mark(targets, el),
    );
  }
  if (settings.hidePromoted) {
    // placementTracking also wraps ordinary videos. Only an enclosing promoted article identifies an ad.
    queryAll(
      document,
      '[data-testid="placementTracking"]:has(article), [data-promoted="true"], article[aria-label="Advertisement"], article[aria-label="Promoted post"]',
    ).forEach((el) => {
      const cell = el.closest('li[data-index], [data-testid="cellInnerDiv"]');
      mark(targets, cell ?? el, cell ? 'collapsed-ad' : 'hidden');
    });
    // Redesigned ad headers pair the advertiser link with its ad menu inside a virtualized row.
    queryAll(
      document,
      'main li[data-index] article div > a:not([href*="/status/"]) + button[data-slot="xds-menu-trigger"]',
    ).forEach((menu) => {
      if (!menu.closest('[data-testid="tweetText"], .whitespace-pre-wrap')) {
        mark(targets, menu.closest('li[data-index]'), 'collapsed-ad');
      }
    });
  }
  if (settings.hideSuggestions) {
    queryAll(
      document,
      '[data-testid="whoToFollow"], [data-testid="UserRecommendations"], aside[aria-label="Who to follow"]',
    ).forEach((el) => mark(targets, el));
    queryAll(document, 'section, aside')
      .filter((el) => !el.closest('article'))
      .forEach((el) => {
        const heading =
          el
            .querySelector(':scope > h2, :scope > div > h2')
            ?.textContent?.trim() ?? '';
        if (
          /^(Who to follow|You might like|Topics to follow|Suggested for you)$/i.test(
            heading,
          )
        ) {
          mark(targets, el);
        }
      });
    if (home && primary) {
      queryAll(
        primary,
        'a[href*="/i/flow/topics_selector"], a[href*="/i/topics/picker/home"]',
      ).forEach((el) =>
        mark(targets, el.closest('[data-testid="cellInnerDiv"]') ?? el),
      );
    }
  }

  const actions: Array<[keyof Settings, string]> = [
    [
      'hideReplyCount',
      '[data-testid="reply"], [data-engagement-action="reply"]',
    ],
    [
      'hideRepostCount',
      '[data-testid="retweet"], [data-testid="unretweet"], [data-engagement-action="repost"], [data-engagement-action="retweet"]',
    ],
    [
      'hideLikeCount',
      '[data-testid="like"], [data-testid="unlike"], [data-engagement-action="like"]',
    ],
    [
      'hideBookmarkCount',
      '[data-testid="bookmark"], [data-testid="removeBookmark"], [data-engagement-action="bookmark"]',
    ],
  ];
  for (const [key, selector] of actions) {
    if (settings[key]) {
      queryAll(document, selector).forEach((el) =>
        hideNumericText(el, targets),
      );
    }
  }
  if (settings.hideViewCount) {
    viewCountTargets(document, targets);
  }
}

export class FollowingController {
  private lastHome = false;
  private attempted = false;

  reset(): void {
    this.attempted = false;
    this.lastHome = false;
  }

  userSelected(): void {
    this.attempted = true;
  }

  reconcile(document: Document): void {
    const home = isHome(location.pathname);
    if (home !== this.lastHome) {
      this.attempted = false;
    }
    this.lastHome = home;
    if (!home || this.attempted) {
      return;
    }
    const primary = document.querySelector(selectors.primary);
    const tab =
      primary &&
      queryAll(primary, '[role="tablist"] [role="tab"]').find((el) => {
        const name = (el.getAttribute('aria-label') ?? el.textContent ?? '')
          .replace(/\s+/g, '')
          .toLowerCase();
        return (
          el.getAttribute('data-testid') === 'FollowingTab' ||
          name === 'following' ||
          name === 'followingfollowing'
        );
      });
    if (!(tab instanceof HTMLElement)) {
      return;
    }
    this.attempted = true;
    if (tab.getAttribute('aria-selected') !== 'true') {
      tab.click();
    }
  }
}
