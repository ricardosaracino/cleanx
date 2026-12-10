import { navigationItems, type Settings } from '../shared/settings.ts';
import { dockTargets } from './dock.ts';
import { mark, type Targets } from './effects.ts';
import { navigationLabelTargets } from './navigation-labels.ts';
import type { PageContext } from './page-context.ts';
import {
  allowsMinimalLayout,
  localLinkPath,
  navigationId,
  queryAll,
  selectors,
} from './selectors.ts';

const composeSelector =
  '[data-testid="SideNav_NewTweet_Button"], #sidebar-compose-post';
const accountAvatar =
  '.x-avatar, [data-slot="xds-avatar"], img[src*="profile_images"], [data-testid^="UserAvatar"]';
const excludedControls =
  'main, article, [role="menu"], dialog, [role="dialog"], [role="tooltip"]';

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

function moreControls(scope: Element, account: Element | null): Element[] {
  return queryAll(scope, 'a, button, [role="button"]').filter((control) => {
    if (
      control.closest(excludedControls) ||
      account?.contains(control) ||
      isAccountControl(control)
    ) {
      return false;
    }
    const label = (
      control.getAttribute('aria-label') ??
      control.textContent ??
      ''
    )
      .replace(/\s+/g, '')
      .toLowerCase();
    return (
      control.matches('[data-testid="AppTabBar_More_Menu"]') ||
      control.querySelector('svg[data-icon="icon-more"]') ||
      label === 'more' ||
      label === 'moremore'
    );
  });
}

function hideNavigationItem(
  item: Element,
  settings: Settings,
  targets: Targets,
): void {
  const id = navigationId(item);
  if (id && settings[`hideNav.${id}`]) {
    mark(targets, item.closest('[role="menuitem"]') ?? item);
  }
}

function moreMenus(document: Document, triggers: Set<Element>): Element[] {
  if (!triggers.size) {
    return [];
  }
  const menus = queryAll(document, '[role="menu"]').filter(
    (menu) => !menu.parentElement?.closest(excludedControls),
  );
  if (!menus.length) {
    return [];
  }
  const owners = queryAll(document, '[aria-controls], [aria-owns]');
  const more = [...triggers];
  return menus.filter((menu) => {
    const labels = (menu.getAttribute('aria-labelledby') ?? '').split(/\s+/);
    const linked = owners.filter((owner) =>
      [owner.getAttribute('aria-controls'), owner.getAttribute('aria-owns')]
        .join(' ')
        .split(/\s+/)
        .some((id) => {
          const target = id && document.getElementById(id);
          return (
            target &&
            target.contains(menu) &&
            menus.every((other) => other === menu || !target.contains(other))
          );
        }),
    );
    if (linked.length || menu.hasAttribute('aria-labelledby')) {
      return (
        linked.some((owner) => triggers.has(owner)) ||
        more.some((trigger) => trigger.id && labels.includes(trigger.id))
      );
    }
    if (
      more.some(
        (trigger) =>
          trigger.contains(menu) || trigger.nextElementSibling === menu,
      )
    ) {
      return true;
    }
    // Unlinked portals sometimes expose only the opener's expanded state.
    if (menus.length !== 1) {
      return false;
    }
    const expanded = queryAll(
      document,
      ':is(button, [role="button"], [aria-haspopup])[aria-expanded="true"]',
    );
    const opener = expanded[0];
    return (
      expanded.length === 1 &&
      !!opener &&
      triggers.has(opener) &&
      !owners.includes(opener)
    );
  });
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
  const hideItems = navigationItems.some(({ id }) => settings[`hideNav.${id}`]);
  const triggers = new Set<Element>();
  for (const nav of queryAll(document, selectors.navigation)) {
    const structure = navigationStructure(nav);
    const account =
      structure?.account && isAccountControl(structure.account)
        ? structure.account
        : null;
    if (settings.hideAccountButton && account && structure) {
      hideControl(account, structure.stack, targets);
    }
    if (settings.hideMore || hideItems) {
      const scope = structure?.stack ?? nav.parentElement ?? nav;
      for (const trigger of moreControls(scope, account)) {
        triggers.add(trigger);
        if (settings.hideMore) {
          hideControl(trigger, scope, targets);
        }
      }
    }
    if (hideItems) {
      queryAll(nav, 'a, button, [role="link"], [role="button"]')
        .filter(
          (item) => !triggers.has(item) && !item.closest(excludedControls),
        )
        .forEach((item) => hideNavigationItem(item, settings, targets));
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
  if (hideItems) {
    for (const menu of moreMenus(document, triggers)) {
      queryAll(
        menu,
        '[role="menuitem"], a, button, [role="link"], [role="button"]',
      )
        .filter((item) => item.closest('[role="menu"]') === menu)
        .forEach((item) => hideNavigationItem(item, settings, targets));
    }
  }
  if (settings.hideLogo) {
    queryAll(document, 'header[role="banner"] h1').forEach((el) =>
      mark(targets, el),
    );
    queryAll(document, '[data-rail-overflow]').forEach((rail) => {
      if (rail.parentElement) {
        queryAll(
          rail.parentElement,
          'a[href]:has(svg[data-icon="icon-logo-x"])',
        )
          .filter(
            (link) =>
              !link.closest(excludedControls) &&
              /^\/(?:home\/?)?$/.test(localLinkPath(link)),
          )
          .forEach((link) => mark(targets, link));
      }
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
