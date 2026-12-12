import type { NavigationId } from '../shared/settings.ts';

// These structural selectors keep matching while the primary column is being
// replaced. Scope modern asides to the known page grid, never arbitrary portals.
const classicMain =
  'html:not([data-app-version]) main[role="main"]:not([class*="--x-main-column-width"])';
export const pageShell = {
  classicMain,
  classicWrappers: `${classicMain} div:has([data-testid="primaryColumn"])`,
  frame: 'div[class*="--x-main-column-width:"]',
  columns:
    'div[class*="--x-main-column-width:"] div[class*="sm:grid-cols-"], main[role="main"] > div:has(> [data-testid="primaryColumn"])',
  layout: `${classicMain}, div:has(> main[class*="--x-main-column-width"]), html[data-app-version] div:has(> main), div[class*="--x-main-column-width:"] div[class*="sm:grid-cols-"] > div:has(> aside), [data-cleanx-shell]`,
};

export const selectors = {
  primary:
    '[data-testid="primaryColumn"], html[data-app-version] main, main[class*="--x-main-column-width"]',
  navigation: 'header[role="banner"] nav, [data-rail-overflow] nav',
  sidebar:
    '[data-testid="sidebarColumn"], html[data-app-version] main ~ aside, main[class*="--x-main-column-width"] ~ aside, div[class*="--x-main-column-width:"] div[class*="sm:grid-cols-"] > div > aside, [data-cleanx-shell] > aside',
  sidebarSearch: 'form[role="search"], form:has(input[role="combobox"])',
  trends:
    'section:not(:has(section)):has([data-testid="trend"], a[href^="/explore/tabs/trending"], a[href^="/i/trending/"])',
  posts: 'article, [data-testid="tweet"]',
  // Redesigned ad headers pair a link with a menu and omit the post timestamp.
  promotedRow:
    'main li[data-index]:not(:has(article a[href*="/status/"] time)):has(article div > a[href]:not([href*="/status/"]) + button[data-slot="xds-menu-trigger"]:not(:where([data-testid="tweetText"] *, .whitespace-pre-wrap *, p *, blockquote *, article article *, [data-testid="quoteTweet"] *, [data-testid="card.wrapper"] *, [role="menu"] *, [role="dialog"] *, dialog *)))',
  hoverCards:
    '[data-testid="HoverCard"], [data-slot="xds-hover-card-content"], [data-slot="xds-hover-card-popup"], [data-slot="xds-hover-card-surface"], [data-slot="hover-card-content"]',
  modernProfile: '[class*="--profile-avatar-size:"]',
};

const reserved = new Set([
  'home',
  'explore',
  'notifications',
  'messages',
  'search',
  'settings',
  'compose',
  'i',
  'jobs',
  'calls',
  'tos',
  'privacy',
  'login',
  'logout',
  'signup',
  'account',
  'intent',
  'hashtag',
]);

export function isProfilePath(pathname: string): boolean {
  const match =
    /^\/([a-zA-Z0-9_]{1,15})(?:\/(all|with_replies|media|highlights|articles|likes|reposts|followers|following|verified_followers|followers_you_follow|affiliates))?\/?$/.exec(
      pathname,
    );
  return !!match?.[1] && !reserved.has(match[1].toLowerCase());
}

export const isProfileContent = (pathname: string) =>
  isProfilePath(pathname) &&
  !/\/(?:followers|following|verified_followers|followers_you_follow|affiliates)\/?$/.test(
    pathname,
  );

export const isHome = (pathname: string) =>
  pathname === '/home' || pathname === '/';
export const isSearch = (pathname: string) =>
  /^\/search(?:\/|$)/.test(pathname);
export const allowsContentWidth = (pathname: string) =>
  !/^\/(?:messages|settings|compose|i\/(?:chat|grok|flow))(?:\/|$)/.test(
    pathname,
  );
export const allowsMinimalLayout = allowsContentWidth;

export function primaryColumn(document: Document): Element | null {
  return (
    queryAll(document, selectors.primary).find(
      (element) => !element.closest('dialog, [role="dialog"], [role="menu"]'),
    ) ?? null
  );
}

const navPaths: Record<Exclude<NavigationId, 'profile'>, RegExp> = {
  home: /^\/home\/?$/,
  explore: /^\/explore(?:\/|$)/,
  notifications: /^\/notifications(?:\/|$)/,
  messages: /^(\/messages(?:\/|$)|\/i\/chat\/?$)/,
  calls: /^\/(?:i\/(?:chat\/)?calls|calls)(?:\/|$)/,
  bookmarks: /^\/i\/(bookmarks|history)(?:\/|$)/,
  lists: /^(?:\/i\/lists|\/[\w]+\/lists)(?:\/|$)/,
  communities: /^(?:\/i\/communities|\/[\w]+\/communities)(?:\/|$)/,
  grok: /^\/i\/grok(?:\/|$)/,
  premium:
    /^\/(?:i\/(?:premium(?:_sign_up)?|verified-choose|verified-get-verified)|settings\/premium)(?:\/|$)/,
  creatorStudio:
    /^\/i\/(?:creator-studio|creator_studio|creatorstudio|creators|studio)(?:\/|$)/,
  jobs: /^\/(?:i\/)?jobs(?:\/|$)/,
  articles: /^\/(?:compose\/articles|i\/articles)(?:\/|$)/,
  topics: /^(?:\/i\/topics|\/[\w]+\/topics)(?:\/|$)/,
  verifiedOrgs: /^\/i\/(?:verified-orgs|organizations)(?:\/|$)/,
};
const testIds: Record<string, NavigationId> = {
  AppTabBar_Home_Link: 'home',
  AppTabBar_Explore_Link: 'explore',
  AppTabBar_Notifications_Link: 'notifications',
  AppTabBar_DirectMessage_Link: 'messages',
  AppTabBar_Profile_Link: 'profile',
  AppTabBar_Calls_Link: 'calls',
  AppTabBar_CreatorStudio_Link: 'creatorStudio',
  'premium-signup-tab': 'premium',
};

export function matchNavigation(
  pathname: string,
  search: string,
  label: string,
  testId: string,
  profileIcon: boolean,
): NavigationId | null {
  if (testIds[testId]) {
    return testIds[testId];
  }
  if (profileIcon) {
    return 'profile';
  }
  const normalizedLabel = label.trim().toLowerCase().replace(/\s+/g, ' ');
  // Exact labels cover overflow actions without URLs, without matching user-authored text.
  if (
    normalizedLabel === 'creator studio' ||
    normalizedLabel === 'creator studiocreator studio'
  ) {
    return 'creatorStudio';
  }
  if (normalizedLabel === 'calls' || normalizedLabel === 'callscalls') {
    return 'calls';
  }
  if (
    pathname === '/i/chat' &&
    new URLSearchParams(search).get('tab') === 'calls'
  ) {
    return 'calls';
  }
  for (const [id, pattern] of Object.entries(navPaths)) {
    if (pattern.test(pathname)) {
      return id as NavigationId;
    }
  }
  return null;
}

export function navigationId(element: Element): NavigationId | null {
  const url = localLinkUrl(element);
  if (!url && element.getAttribute('href')) {
    return null;
  }
  return matchNavigation(
    url?.pathname ?? '',
    url?.search ?? '',
    element.getAttribute('aria-label') ?? element.textContent ?? '',
    element.getAttribute('data-testid') ?? '',
    !!element.querySelector('svg[data-icon="icon-person"]'),
  );
}

export function queryAll(scope: ParentNode, selector: string): Element[] {
  return Array.from(scope.querySelectorAll(selector));
}

export function localLinkUrl(link: Element): URL | null {
  const href = link.getAttribute('href');
  if (!href) {
    return null;
  }
  try {
    const url = new URL(href, location.origin);
    return url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

export function localLinkPath(link: Element): string {
  return localLinkUrl(link)?.pathname ?? '';
}

export function profileScopes(document: Document, pathname: string): Element[] {
  const scopes = new Set(queryAll(document, selectors.hoverCards));
  // Some X rollouts render user previews through a generic popover surface. Require profile-specific
  // links and an avatar before treating a popup as a profile, and never touch an editing form.
  queryAll(
    document,
    '[data-slot="xds-popover-surface"], [data-slot="xds-popover-content"], [role="tooltip"], [role="dialog"]',
  ).forEach((popup) => {
    if (
      popup.querySelector('input, textarea, form, [contenteditable="true"]')
    ) {
      return;
    }
    if (
      popup.querySelector(
        '.x-avatar, [data-slot="xds-avatar"], [data-testid^="UserAvatar"], img[src*="profile_images"]',
      ) &&
      queryAll(popup, 'a[href]').some((link) => {
        const path = localLinkPath(link);
        return (
          isProfilePath(path) &&
          /\/(following|followers|verified_followers)\/?$/.test(path)
        );
      })
    ) {
      scopes.add(popup);
    }
  });
  if (isProfilePath(pathname)) {
    const primary = primaryColumn(document);
    if (primary) {
      queryAll(
        primary,
        `${selectors.modernProfile}, [data-testid="profile-header"]`,
      )
        .filter(
          (scope) =>
            !scope.closest(
              'article, [data-testid="UserCell"], [role="dialog"], form, [contenteditable="true"]',
            ),
        )
        .forEach((scope) => scopes.add(scope));
      queryAll(
        primary,
        '[data-testid="UserProfileHeader_Items"], [data-testid="UserDescription"], [data-testid="UserName"], [data-testid="UserProfessionalCategory"]',
      ).forEach((anchor) => {
        if (
          !anchor.closest(
            'article, [data-testid="tweet"], [data-testid="UserCell"], [role="dialog"]',
          ) &&
          anchor.parentElement
        ) {
          scopes.add(anchor.parentElement);
        }
      });
    }
  }
  return [...scopes].filter(
    (scope) =>
      !scope.closest(
        'article, [data-testid="tweet"], form, [contenteditable="true"]',
      ),
  );
}
