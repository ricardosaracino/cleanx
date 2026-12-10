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
const virtualRows = '[data-testid="cellInnerDiv"], li[data-index]';
const rows = `${virtualRows}, [role="listitem"]`;
const controls =
  'a[href], button, [role="button"], [role="link"], input, select, textarea';
const userCell = '[data-testid="UserCell"]';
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

function followButton(button: Element): boolean {
  return /^(follow|follow back|following|requested)( @\w+)?$/i.test(
    (button.getAttribute('aria-label') ?? text(button)).trim(),
  );
}

function profileLink(link: Element): boolean {
  const path = localLinkPath(link);
  return /^\/\w{1,15}\/?$/.test(path) && isProfilePath(path);
}

function accountParts(element: Element): Element[] {
  if (element.matches(userCell)) {
    return [element];
  }
  const parts = queryAll(element, userCell);
  for (const follow of queryAll(element, 'button, [role="button"]')) {
    if (follow.closest(userCell) || !followButton(follow)) {
      continue;
    }
    // Find the smallest group that actually ties this Follow button to a profile.
    for (
      let group = follow.parentElement;
      group && element.contains(group);
      group = group.parentElement
    ) {
      const avatar = group.querySelector(avatars);
      if (!avatar) {
        continue;
      }
      const links = queryAll(group, 'a[href]').filter(profileLink);
      if (!links.length) {
        continue;
      }
      const profile =
        links.find((link) => link.contains(avatar)) ??
        (links.length === 1 ? links[0] : null);
      if (!profile) {
        break;
      }
      const handle = localLinkPath(profile).split('/')[1]?.toLowerCase();
      const account = [
        avatar,
        follow,
        ...links.filter(
          (link) => localLinkPath(link).split('/')[1]?.toLowerCase() === handle,
        ),
      ];
      if (onlyContent(group, account)) {
        parts.push(group);
      } else {
        parts.push(...account);
      }
      break;
    }
  }
  return parts;
}

function onlyContent(node: Node, content: readonly Element[]): boolean {
  if (
    (node instanceof Element && content.includes(node)) ||
    node.nodeType === Node.COMMENT_NODE
  ) {
    return true;
  }
  if (node.nodeType === Node.TEXT_NODE) {
    return !node.textContent?.trim();
  }
  return (
    node instanceof Element &&
    node.matches('div, span, section, aside, ol, ul, li') &&
    !node.matches(
      '[role]:not([role="presentation"], [role="none"], [role="list"], [role="listitem"])',
    ) &&
    [...node.childNodes].every((child) => onlyContent(child, content))
  );
}

function hide(element: Element, targets: Targets): void {
  const row = element.closest(virtualRows);
  if (row && safe(row) && onlyContent(row, [element])) {
    // Like ads, virtualized suggestion rows need a nonzero measured height.
    mark(targets, row, 'collapsed-suggestion');
  } else {
    mark(targets, element);
  }
}

function topicLink(link: Element): boolean {
  return /^\/i\/(?:topics\/(?:\d+|picker\/home)|flow\/topics_selector)\/?$/.test(
    localLinkPath(link),
  );
}

function connectLink(link: Element): boolean {
  return /^\/i\/connect_people\/?$/.test(localLinkPath(link));
}

function hideParts(
  container: Element,
  parts: Element[],
  targets: Targets,
): void {
  if (onlyContent(container, parts)) {
    hide(container, targets);
  } else {
    parts.forEach((part) => hide(part, targets));
  }
}

function hideCard(card: Element, targets: Targets): void {
  const allHeadings = queryAll(card, headings);
  const titles = allHeadings.filter(suggestionHeading);
  const entries = [
    ...accountParts(card),
    ...queryAll(card, 'a[href]').filter(
      (link) => topicLink(link) || connectLink(link),
    ),
  ];
  const explicit = card.matches(explicitCards);
  if (explicit) {
    entries.push(
      ...queryAll(card, 'button, [role="button"]').filter(followButton),
      ...queryAll(card, 'a[href]').filter(
        (link) => profileLink(link) && link.querySelector(avatars),
      ),
    );
  }
  // Dedicated widgets can include descriptive copy and unlabelled account rows.
  if (
    titles.length === allHeadings.length &&
    (explicit || !entries.length) &&
    queryAll(card, controls).every((control) =>
      entries.some((entry) => entry.contains(control)),
    )
  ) {
    hide(card, targets);
    return;
  }
  hideParts(card, [...titles, ...entries], targets);
}

function adjacentEntries(
  heading: Element,
  scope: Element,
  targets: Targets,
): void {
  const row = heading.closest(rows);
  let first = heading;
  if (row && scope.contains(row) && safe(row) && onlyContent(row, [heading])) {
    first = row;
  } else {
    while (
      first.parentElement?.matches('div, span') &&
      first.parentElement !== scope &&
      onlyContent(first.parentElement, [heading])
    ) {
      first = first.parentElement;
    }
    if (
      first.parentElement === scope ||
      first.parentElement?.matches('[role="feed"], [aria-label^="Timeline"]')
    ) {
      return;
    }
  }
  // A mixed card may have a second heading or a post. Follow consecutive
  // recommendation entries and stop as soon as another module starts.
  const siblings = first === row ? rows : '*';
  let next = first.nextElementSibling;
  while (
    next?.matches(siblings) &&
    safe(next) &&
    !next.matches(headings) &&
    !next.querySelector(headings)
  ) {
    const parts = accountParts(next);
    if (!parts.length) {
      break;
    }
    hideParts(next, parts, targets);
    next = next.nextElementSibling;
  }
  if (next === first.nextElementSibling) {
    return;
  }
  hide(first, targets);
  if (
    next?.matches(siblings) &&
    safe(next) &&
    !next.matches(headings) &&
    !next.querySelector(headings)
  ) {
    const links = (
      next.matches('a[href]') ? [next] : queryAll(next, 'a[href]')
    ).filter(connectLink);
    if (links.length) {
      hideParts(next, links, targets);
    }
  }
}

function headingCard(heading: Element, scope: Element): Element | null {
  for (
    let container = heading.parentElement;
    container && container !== scope;
    container = container.parentElement
  ) {
    // A feed containing separate heading/account rows is handled by adjacentEntries.
    // Never climb into the feed itself or swallow a neighboring content module.
    if (
      !safe(container) ||
      container.matches('[role="feed"], [aria-label^="Timeline"]') ||
      container.querySelector(virtualRows) ||
      queryAll(container, headings).some(
        (other) => other !== heading && !heading.contains(other),
      )
    ) {
      return null;
    }
    const accounts = accountParts(container).length > 0;
    if (
      (container.matches('section, aside') ||
        (container.matches('div') && accounts)) &&
      !onlyContent(container, [heading])
    ) {
      return container;
    }
    if (container.matches(rows)) {
      return accounts ? container : null;
    }
  }
  return null;
}

function accessibleName(element: Element): string {
  const ids =
    element.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? [];
  const referenced = ids
    .map((id) => {
      const label = element.ownerDocument.getElementById(id);
      return label ? text(label) : '';
    })
    .join(' ')
    .trim();
  return referenced || element.getAttribute('aria-label')?.trim() || '';
}

function recommendationCarousel(carousel: Element): boolean {
  const name = accessibleName(carousel);
  if (
    !/\bcarousel$/i.test(name) &&
    !carousel.matches('[aria-roledescription="carousel" i]')
  ) {
    return false;
  }
  const topics = /^(?:topics(?: to follow)?|suggested topics)(?: carousel)?$/i;
  return (
    topics.test(name) ||
    topics.test(accessibleName(carousel.parentElement!)) ||
    queryAll(carousel, 'a[href]').some(topicLink) ||
    accountParts(carousel).length > 0
  );
}

export function suggestionTargets(
  document: Document,
  targets: Targets,
  page: PageContext,
): void {
  // Explicit recommendation IDs remain useful outside profile/Home routes.
  queryAll(document, explicitCards)
    .filter(safe)
    .forEach((card) => hideCard(card, targets));

  const primary = primaryColumn(document);
  const scopes = queryAll(document, selectors.sidebar).filter(
    (sidebar) => !sidebar.closest(protectedAncestors),
  );
  if (primary && (isHome(page.pathname) || isProfileContent(page.pathname))) {
    scopes.push(primary);
  } else if (
    primary &&
    /^\/(?:notifications|i\/(?:bookmarks|history))(?:\/|$)/.test(page.pathname)
  ) {
    for (const card of queryAll(primary, 'section, aside')) {
      const heading = card.querySelector(':scope > h2, :scope > div > h2');
      if (
        heading &&
        suggestionHeading(heading) &&
        safe(card) &&
        !card.querySelector(virtualRows) &&
        queryAll(card, headings).length === 1 &&
        !card.matches('[role="feed"], [aria-label^="Timeline"]')
      ) {
        hideCard(card, targets);
      }
    }
  }
  for (const scope of scopes) {
    for (const heading of queryAll(scope, headings).filter(
      (heading) => safe(heading) && suggestionHeading(heading),
    )) {
      const card = headingCard(heading, scope);
      if (card) {
        hideCard(card, targets);
      } else {
        adjacentEntries(heading, scope, targets);
      }
    }
    // Minimal Twitter's accessible-list pattern also covers topics without a Follow button.
    queryAll(
      scope,
      'section[aria-labelledby^="accessible-list-"] > div:is([aria-label], [aria-roledescription="carousel" i], [aria-labelledby])',
    )
      .filter((carousel) => safe(carousel) && recommendationCarousel(carousel))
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
