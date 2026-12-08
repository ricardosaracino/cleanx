import type { Settings } from '../shared/settings.ts';
import { dockTargets } from './dock.ts';
import { mark, type Targets } from './effects.ts';
import { navigationLabelTargets } from './navigation-labels.ts';
import type { PageContext } from './page-context.ts';
import {
  allowsMinimalLayout,
  navigationId,
  queryAll,
  selectors,
} from './selectors.ts';

const composeSelector =
  '[data-testid="SideNav_NewTweet_Button"], #sidebar-compose-post';
const accountAvatar =
  '.x-avatar, [data-slot="xds-avatar"], img[src*="profile_images"], [data-testid^="UserAvatar"]';
const excludedControls =
  'main, article, [role="menu"], [role="dialog"], [role="tooltip"]';

function isAccountControl(element: Element): boolean {
  return (
    element.matches('[data-testid="SideNav_AccountSwitcher_Button"]') ||
    !!element.querySelector(accountAvatar)
  );
}

function hideControl(
  control: Element,
  boundary: Element,
  targets: Targets,
): void {
  mark(targets, control);
  // Collapse dedicated padding/spacer wrappers without hiding adjacent actions.
  for (
    let parent = control.parentElement;
    parent &&
    parent !== boundary &&
    !parent.matches('nav, header[role="banner"], [data-rail-overflow]') &&
    parent.childElementCount === 1 &&
    !Array.from(parent.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    );
    parent = parent.parentElement
  ) {
    mark(targets, parent);
  }
}

function hideMoreControls(
  scope: Element,
  account: Element | null,
  targets: Targets,
): void {
  for (const control of queryAll(scope, 'a, button, [role="button"]')) {
    if (
      control.closest(excludedControls) ||
      account?.contains(control) ||
      isAccountControl(control)
    ) {
      continue;
    }
    const label = (
      control.getAttribute('aria-label') ??
      control.textContent ??
      ''
    )
      .replace(/\s+/g, '')
      .toLowerCase();
    if (
      control.matches('[data-testid="AppTabBar_More_Menu"]') ||
      control.querySelector('svg[data-icon="icon-more"]') ||
      label === 'more' ||
      label === 'moremore'
    ) {
      hideControl(control, scope, targets);
    }
  }
}

function navigationStructure(nav: Element) {
  const modernRail = nav.closest('[data-rail-overflow]');
  const header = nav.closest('header[role="banner"]');
  const scope = modernRail?.parentElement ?? header;
  if (!scope) {
    return null;
  }
  const accountCandidates = queryAll(
    scope,
    '[data-testid="SideNav_AccountSwitcher_Button"], button[data-slot="xds-menu-trigger"]',
  ).filter(
    (el) =>
      !nav.contains(el) &&
      !modernRail?.contains(el) &&
      !el.closest(excludedControls),
  );
  const account =
    accountCandidates.find(isAccountControl) ??
    (accountCandidates.length === 1 ? accountCandidates[0] : null);
  let stack = modernRail?.parentElement ?? nav.parentElement;
  if (account) {
    while (stack && !stack.contains(account) && stack !== scope) {
      stack = stack.parentElement;
    }
  }
  if (!stack) {
    return null;
  }
  let scroll = modernRail ?? nav;
  while (scroll.parentElement && scroll.parentElement !== stack) {
    scroll = scroll.parentElement;
  }
  let fixed = header ?? stack;
  const columns = modernRail?.closest('div[class*="sm:grid-cols-"]');
  if (columns) {
    while (fixed.parentElement && fixed.parentElement !== columns) {
      fixed = fixed.parentElement;
    }
  }
  return { account, fixed, scroll, stack };
}

export function navigationTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
  page: PageContext,
): void {
  const minimal = settings.minimalLayout && allowsMinimalLayout(page.pathname);
  for (const nav of queryAll(document, selectors.navigation)) {
    const structure = navigationStructure(nav);
    const account =
      structure?.account && isAccountControl(structure.account)
        ? structure.account
        : null;
    if (settings.hideAccountButton && account && structure) {
      hideControl(account, structure.stack, targets);
    }
    if (settings.hideMore) {
      hideMoreControls(
        structure?.stack ??
          nav.closest('[data-rail-overflow]') ??
          nav.parentElement ??
          nav,
        account,
        targets,
      );
    }
    if (structure && (minimal || settings.centerNavigation)) {
      const { account, fixed, scroll, stack } = structure;
      mark(targets, stack, 'nav-stack');
      mark(targets, scroll, 'nav-scroll');
      if (minimal) {
        mark(targets, fixed, 'nav-fixed');
      }
      // Remove bottom-pushing margins from the entire account branch, leaving
      // X's nodes and event handlers in place. Only the navigation can scroll.
      for (
        let branch = account;
        branch && branch !== stack;
        branch = branch.parentElement
      ) {
        mark(targets, branch, 'nav-account');
      }
      if (minimal) {
        for (const compose of queryAll(stack, composeSelector)) {
          mark(targets, compose, 'compose');
          for (
            let space = compose.parentElement;
            space &&
            space !== scroll &&
            space !== stack &&
            space.childElementCount === 1;
            space = space.parentElement
          ) {
            mark(targets, space, 'compose-space');
          }
        }
      }
    }
    if (settings.navigationLabels !== 'default') {
      mark(targets, structure?.stack, 'nav-frame');
      navigationLabelTargets(nav, structure?.account, targets);
    }
    if (settings.hideUnreadBadge) {
      queryAll(
        nav,
        '[data-testid="icon-badge"], [data-testid="unread-badge"], [data-unread-count], svg + div[aria-label], span[aria-hidden="true"].relative > :not(:first-child)',
      ).forEach((el) => mark(targets, el));
      if (structure?.account) {
        queryAll(structure.account, '.bg-btn-brand')
          .filter((el) => !el.closest('[role="menu"], [role="dialog"]'))
          .forEach((el) => mark(targets, el));
      }
    }
  }
  for (const item of queryAll(document, selectors.navigationItems)) {
    const id = navigationId(item);
    if (id && settings[`hideNav.${id}`]) {
      mark(targets, item.closest('[role="menuitem"]') ?? item);
    }
  }
  if (settings.hideLogo) {
    queryAll(
      document,
      'header[role="banner"] h1, [data-rail-overflow] a:has(svg[data-icon="icon-logo-x"])',
    ).forEach((el) => mark(targets, el));
    queryAll(document, '[data-rail-overflow]').forEach((rail) => {
      rail.parentElement
        ?.querySelectorAll(
          ':scope > :not([data-rail-overflow]) a:has(svg[data-icon="icon-logo-x"])',
        )
        .forEach((el) => mark(targets, el));
    });
  }
  if (settings.hideUnreadBadge) {
    queryAll(
      document,
      '[data-testid="SideNav_AccountSwitcher_Button"] svg + div[aria-label]',
    ).forEach((el) => mark(targets, el));
  }
  if (settings.hidePostButton) {
    queryAll(document, composeSelector).forEach((el) => mark(targets, el));
  }
  if (minimal || settings.hideGrokDrawer) {
    dockTargets(document, settings, targets);
  }
}
