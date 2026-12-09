import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import {
  isHome,
  isProfileContent,
  isProfilePath,
  localLinkPath,
  primaryColumn,
  queryAll,
  selectors,
} from './selectors.ts';

const explicitCards =
  '[data-testid="whoToFollow"], [data-testid="UserRecommendations"], aside[aria-label="Who to follow"]';
const headings = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
const rows = '[data-testid="cellInnerDiv"], li[data-index]';
const avatars =
  '.x-avatar, [data-slot="xds-avatar"], [data-testid^="UserAvatar"], img[src*="profile_images"]';
const protectedContent = `${selectors.posts}, dialog, [role="dialog"], [role="menu"], [role="tooltip"], ${selectors.hoverCards}, [data-slot^="xds-popover"], nav, [role="navigation"], form, [contenteditable="true"], [role="tablist"], [data-testid="profile-header"], [data-testid="UserProfileHeader_Items"], ${selectors.modernProfile}, [aria-label="Lists timeline"]`;
const protectedAncestors = `${protectedContent}, [data-testid="tweetText"], [data-testid="UserDescription"], [data-profile-bio]`;

function text(element: Element): string {
  return (element.textContent ?? '').trim().replace(/\s+/g, ' ');
}

function suggestionHeading(element: Element): boolean {
  return /^(Who to follow|You might like|Topics to follow|Suggested for you|Follower suggestions)$/i.test(
    text(element),
  );
}

function safe(element: Element): boolean {
  return (
    !element.closest(protectedAncestors) &&
    !element.querySelector(protectedContent)
  );
}

function accountContent(element: Element): boolean {
  if (
    element.matches('[data-testid="UserCell"]') ||
    element.querySelector('[data-testid="UserCell"]')
  ) {
    return true;
  }
  // Modern account cards have no test IDs. Require an avatar, a local profile
  // link, and a follow action together, never an arbitrary link or button.
  return (
    !!element.querySelector(avatars) &&
    queryAll(element, 'a[href]').some((link) => {
      const path = localLinkPath(link);
      return /^\/[\w]{1,15}\/?$/.test(path) && isProfilePath(path);
    }) &&
    queryAll(element, 'button, [role="button"]').some((button) =>
      /^(follow|follow back|following|requested)( @\w+)?$/i.test(
        (button.getAttribute('aria-label') ?? text(button)).trim(),
      ),
    )
  );
}

function onlyContent(node: Node, content: Element): boolean {
  if (node === content || node.nodeType === Node.COMMENT_NODE) {
    return true;
  }
  if (node.nodeType === Node.TEXT_NODE) {
    return !node.textContent?.trim();
  }
  return (
    node instanceof Element &&
    node.matches('div, span, section, aside, li') &&
    !node.matches('[role]:not([role="presentation"], [role="none"])') &&
    [...node.childNodes].every((child) => onlyContent(child, content))
  );
}

function hide(element: Element, targets: Targets): void {
  const row = element.closest(rows);
  if (row && safe(row) && onlyContent(row, element)) {
    // Like ads, virtualized suggestion rows need a nonzero measured height.
    mark(targets, row, 'collapsed-suggestion');
  } else {
    mark(targets, element);
  }
}

function footer(element: Element): boolean {
  const controls = queryAll(element, 'a[href], button, [role="button"], input');
  const link = controls[0];
  return (
    controls.length === 1 &&
    !!link &&
    /^\/i\/connect_people\/?$/.test(localLinkPath(link)) &&
    text(element) === text(link)
  );
}

function splitRows(heading: Element, scope: Element, targets: Targets): void {
  const first = heading.closest(rows);
  if (
    !first ||
    first === scope ||
    !scope.contains(first) ||
    !safe(first) ||
    !onlyContent(first, heading)
  ) {
    return;
  }
  const accounts: Element[] = [];
  let next = first.nextElementSibling;
  while (
    next?.matches(rows) &&
    safe(next) &&
    !next.querySelector(headings) &&
    accountContent(next)
  ) {
    accounts.push(next);
    next = next.nextElementSibling;
  }
  if (!accounts.length) {
    return;
  }
  [first, ...accounts].forEach((row) => hide(row, targets));
  if (
    next?.matches(rows) &&
    safe(next) &&
    !next.querySelector(headings) &&
    footer(next)
  ) {
    hide(next, targets);
  }
}

function headingCard(heading: Element, scope: Element): Element | null {
  for (
    let container = heading.parentElement;
    container && container !== scope;
    container = container.parentElement
  ) {
    // A feed containing separate heading/account rows is handled by splitRows.
    // Never climb into the feed itself or swallow a neighboring content module.
    if (
      !safe(container) ||
      container.matches('[role="feed"], [aria-label^="Timeline"]') ||
      container.querySelector(rows) ||
      queryAll(container, headings).some(
        (other) => other !== heading && !heading.contains(other),
      )
    ) {
      return null;
    }
    const accounts = accountContent(container);
    if (
      (container.matches('section, aside') ||
        (container.matches('div') && accounts)) &&
      !onlyContent(container, heading)
    ) {
      return container;
    }
    if (container.matches(rows)) {
      return accounts ? container : null;
    }
  }
  return null;
}

export function suggestionTargets(
  document: Document,
  targets: Targets,
  page: PageContext,
): void {
  // Explicit recommendation IDs remain useful outside profile/Home routes.
  queryAll(document, explicitCards)
    .filter(safe)
    .forEach((card) => hide(card, targets));

  const primary = primaryColumn(document);
  const scopes = queryAll(document, selectors.sidebar).filter(
    (sidebar) => !sidebar.closest(protectedAncestors),
  );
  if (primary && (isHome(page.pathname) || isProfileContent(page.pathname))) {
    scopes.push(primary);
  }
  for (const scope of scopes) {
    for (const heading of queryAll(scope, headings).filter(
      (heading) => safe(heading) && suggestionHeading(heading),
    )) {
      splitRows(heading, scope, targets);
      const card = headingCard(heading, scope);
      if (card) {
        hide(card, targets);
      }
    }
    // Minimal Twitter's accessible-list carousel pattern, further bounded by
    // account evidence. Media carousels and Lists timelines remain native.
    queryAll(
      scope,
      'section[aria-labelledby^="accessible-list-"] > div[aria-label$="Carousel"]',
    )
      .filter((carousel) => safe(carousel) && accountContent(carousel))
      .forEach((carousel) => hide(carousel, targets));
  }
  if (primary && isHome(page.pathname)) {
    queryAll(primary, 'a[href]')
      .filter(
        (link) =>
          safe(link) &&
          /^\/i\/(?:flow\/topics_selector|topics\/picker\/home)\/?$/.test(
            localLinkPath(link),
          ),
      )
      .forEach((link) => hide(link, targets));
  }
}
