import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import {
  isProfileContent,
  isProfilePath,
  localLinkPath,
  primaryColumn,
  profileScopes,
  queryAll,
  selectors,
} from './selectors.ts';

const protectedContent =
  'article, [data-testid="tweet"], [data-testid="UserCell"], form, [contenteditable="true"]';

function safe(element: Element, scope: Element): boolean {
  if (element.closest('form, [contenteditable="true"]')) {
    return false;
  }
  const protectedParent = element.closest(protectedContent);
  return !protectedParent || !scope.contains(protectedParent);
}

const wrappers = 'div, span, section, p';
const bio =
  '[data-testid="UserDescription"], [data-profile-bio], div.whitespace-pre-wrap[dir="auto"]';

const bioTranslation =
  '[data-testid="UserDescriptionTranslation"], [data-testid="UserDescriptionTranslate"], [data-profile-bio-translation]';

const verificationExcluded = `${protectedContent}, ${bio}, ${bioTranslation}, ${selectors.hoverCards}, dialog, [role="dialog"], [role="menu"], [role="tooltip"], [data-slot^="xds-popover-"], [data-testid="UserName"], [data-testid="UserProfileHeader_Items"]`;
const verificationActions = 'a[href], button, [role="button"]';
const visitorUpsell = '[data-testid="verified_profile_visitor_upsell"]';

function controlLabel(element: Element): string {
  return (element.getAttribute('aria-label') ?? element.textContent ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function bannerDecoration(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return !node.textContent?.trim();
  }
  if (!(node instanceof Element)) {
    return true;
  }
  if (node.matches('button, [role="button"]')) {
    return /^(close|dismiss)(?: (?:this )?(?:banner|message))?$/i.test(
      controlLabel(node),
    );
  }
  return node.matches(wrappers) && [...node.childNodes].every(bannerDecoration);
}

function verificationBanners(primary: Element, scopes: Element[]): Element[] {
  // The native ID identifies the whole card, including its unlabeled close
  // button, even before profile metadata or the banner's contents hydrate.
  const banners = new Set(
    queryAll(primary, visitorUpsell).filter(
      (card) => !card.closest(`${verificationExcluded}, [role="tablist"]`),
    ),
  );
  const headers = scopes.filter(
    (scope) => primary.contains(scope) && !scope.closest(verificationExcluded),
  );
  if (!headers.length) {
    return [...banners];
  }
  const tabs = queryAll(primary, '[role="tablist"]').find(
    (element) => !element.closest(verificationExcluded),
  );
  const before = (first: Element, second: Element) =>
    !!(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    );
  for (const heading of queryAll(
    primary,
    'h1, h2, h3, [role="heading"], div, span, p, strong',
  )) {
    if (
      heading.closest(
        `${visitorUpsell}, ${verificationExcluded}, ${verificationActions}, [role="tablist"]`,
      ) ||
      !/^you aren['’]t verified yet$/i.test(
        (heading.textContent ?? '').trim().replace(/\s+/g, ' '),
      ) ||
      !headers.some(
        (header) =>
          header.contains(heading) ||
          (tabs && before(header, heading) && before(heading, tabs)),
      )
    ) {
      continue;
    }
    // A rollout may place the callout inside the profile header or between the
    // header and its tabs. Never climb into a wrapper containing profile details.
    for (
      let card = heading.parentElement;
      card && card !== primary && card.matches(wrappers);
      card = card.parentElement
    ) {
      if (
        card.querySelector(`${verificationExcluded}, [role="tablist"]`) ||
        headers.some((header) => card!.contains(header))
      ) {
        break;
      }
      if (
        !queryAll(card, verificationActions).some(
          (action) =>
            /^get verified$/i.test(controlLabel(action)) &&
            (!action.hasAttribute('href') || !!localLinkPath(action)),
        )
      ) {
        continue;
      }
      // The dismiss control can be a sibling of the title/body/action wrapper.
      while (
        card.parentElement &&
        card.parentElement !== primary &&
        card.parentElement.matches(wrappers) &&
        !headers.includes(card.parentElement) &&
        [...card.parentElement.childNodes].every(
          (node) => node === card || bannerDecoration(node),
        )
      ) {
        card = card.parentElement;
      }
      banners.add(card);
      break;
    }
  }
  return [...banners];
}

function emptyFollowMessages(scope: Element): Element[] {
  const excluded = `${bio}, ${bioTranslation}, a, button, [role="button"], [role="link"], [role="menuitem"]`;
  const messages = queryAll(scope, wrappers).filter(
    (element) =>
      safe(element, scope) &&
      !element.closest(excluded) &&
      !element.querySelector(`${excluded}, ${protectedContent}`) &&
      /^not followed by anyone you['’]re following$/i.test(
        (element.textContent ?? '').trim().replace(/\s+/g, ' '),
      ),
  );
  // Mark only the message itself; compactWrappers handles its empty ancestors.
  return messages.filter(
    (element) =>
      !messages.some((other) => other !== element && element.contains(other)),
  );
}

function translationControl(element: Element): boolean {
  if (
    element.matches('a[href]:not([role="button"])') &&
    !['', '#'].includes(element.getAttribute('href')!)
  ) {
    return false;
  }
  return (
    element.matches('button, [role="button"], a') &&
    /^(show translation|translate bio|show original|view original)$/i.test(
      (element.getAttribute('aria-label') ?? element.textContent ?? '')
        .trim()
        .replace(/\s+/g, ' '),
    )
  );
}

// Only inspect adjacent bio branches; identical labels in posts or other profile
// fields are not translation controls for this biography.
function bioTranslations(field: Element, scope: Element): Element[] {
  const translations: Element[] = [];
  let branch = field;
  while (
    branch.parentElement &&
    branch.parentElement !== scope &&
    branch.parentElement.matches(wrappers) &&
    [...branch.parentElement.childNodes].every(
      (node) =>
        node === branch ||
        node.nodeType === Node.COMMENT_NODE ||
        (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()),
    )
  ) {
    branch = branch.parentElement;
  }
  const adjacent = branch.nextElementSibling;
  if (adjacent) {
    for (const control of [
      adjacent,
      ...queryAll(adjacent, 'button, [role="button"], a'),
    ]) {
      if (translationControl(control) && safe(control, scope)) {
        translations.push(control);
        // A translated bio may share this dedicated block with its switch.
        translations.push(...queryAll(adjacent, `${bio}, ${bioTranslation}`));
      }
    }
  }
  return translations;
}

function mutualDecoration(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return !node.textContent?.trim();
  }
  if (!(node instanceof Element)) {
    return true;
  }
  if (
    node.matches(
      '.x-avatar, [data-slot="xds-avatar"], [data-testid^="UserAvatar"], img[src*="profile_images"]',
    )
  ) {
    return true;
  }
  return (
    node.matches(`${wrappers}, a`) &&
    !node.matches('[role="button"], [role="link"], [role="menuitem"]') &&
    !node.matches('a:not(:has(img, .x-avatar, [data-slot="xds-avatar"]))') &&
    [...node.childNodes].every(mutualDecoration)
  );
}

function mutualBlock(field: Element, scope: Element): Element {
  let block = field;
  while (
    block.parentElement &&
    block.parentElement !== scope &&
    block.parentElement.matches(wrappers) &&
    [...block.parentElement.childNodes].every(
      (node) => node === block || mutualDecoration(node),
    )
  ) {
    block = block.parentElement;
  }
  return block;
}

function emptyAfterHiding(node: Node, targets: Targets): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return !node.textContent?.trim();
  }
  if (!(node instanceof Element)) {
    return true;
  }
  if (targets.get(node)?.has('data-cleanx-hidden')) {
    return true;
  }
  return (
    node.matches(wrappers) &&
    !node.matches(
      '[role="button"], [role="link"], [role="menuitem"], [role="img"], .x-avatar, [data-slot="xds-avatar"]',
    ) &&
    [...node.childNodes].every((child) => emptyAfterHiding(child, targets))
  );
}

function compactWrappers(
  scope: Element,
  fields: Element[],
  targets: Targets,
): void {
  // Use intended targets, not computed display from the previous pass, so toggling
  // a field back on cannot leave a shared row hidden or trigger an observer loop.
  for (const field of fields) {
    for (
      let parent = field.parentElement;
      parent &&
      parent !== scope &&
      scope.contains(parent) &&
      parent.matches(wrappers) &&
      emptyAfterHiding(parent, targets);
      parent = parent.parentElement
    ) {
      mark(targets, parent);
    }
  }
}

export function profileTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
  page: PageContext,
): void {
  if (
    ![
      'hideVerificationBanner',
      'hideBio',
      'hideProfessionalCategory',
      'hideLocation',
      'hideWebsite',
      'hideMutualFollowers',
      'hideFollowCount',
      'hideAffiliates',
    ].some((key) => settings[key as keyof Settings])
  ) {
    return;
  }
  const scopes = profileScopes(document, page.pathname);
  if (settings.hideVerificationBanner && isProfileContent(page.pathname)) {
    const primary = primaryColumn(document);
    if (primary) {
      const banners = verificationBanners(primary, scopes);
      banners.forEach((banner) => mark(targets, banner));
      compactWrappers(primary, banners, targets);
    }
  }
  for (const scope of scopes) {
    const fields: Element[] = [];
    const hideElement = (element: Element | null) => {
      if (element && safe(element, scope)) {
        mark(targets, element);
        fields.push(element);
      }
    };
    const hide = (selector: string) =>
      queryAll(scope, selector)
        .filter((element) => safe(element, scope))
        .forEach(hideElement);
    if (settings.hideBio) {
      for (const field of queryAll(scope, bio).filter((el) =>
        safe(el, scope),
      )) {
        hideElement(field);
        bioTranslations(field, scope).forEach(hideElement);
      }
      hide(bioTranslation);
    }
    if (settings.hideProfessionalCategory) {
      hide(
        '[data-testid="UserProfessionalCategory"], [data-profile-field="professional-category"]',
      );
    }
    if (settings.hideLocation) {
      hide('[data-testid="UserLocation"], [data-profile-field="location"]');
      queryAll(
        scope,
        'svg:is([data-icon="icon-location"], [data-icon="icon-location-pin"], [data-icon="icon-pin"], [data-icon="icon-map-pin"])',
      ).forEach((svg) => {
        if (safe(svg, scope)) {
          hideElement(svg.parentElement);
        }
      });
    }
    if (settings.hideWebsite) {
      hide('[data-testid="UserUrl"], [data-profile-field="website"]');
      queryAll(scope, 'svg[data-icon="icon-link"]').forEach((svg) => {
        if (safe(svg, scope) && svg.parentElement?.querySelector('a[href]')) {
          hideElement(svg.parentElement);
        }
      });
    }
    if (settings.hideMutualFollowers) {
      queryAll(
        scope,
        'a[href*="/followers_you_follow"], [data-testid="UserFollowersYouKnow"], [data-testid="UserFollowedBy"], [data-profile-field="mutual-followers"]',
      )
        .filter(
          (el) =>
            safe(el, scope) &&
            !el.closest(bio) &&
            (!el.matches('a') ||
              /\/followers_you_follow\/?$/.test(localLinkPath(el))),
        )
        .forEach((el) => {
          const block = mutualBlock(el, scope);
          mark(targets, block);
          fields.push(block);
        });
    }
    if (settings.hideFollowCount) {
      emptyFollowMessages(scope).forEach(hideElement);
      queryAll(scope, 'a[href]').forEach((link) => {
        if (
          /\/(followers|verified_followers|following)\/?$/.test(
            localLinkPath(link),
          ) &&
          safe(link, scope) &&
          !link.closest(bio)
        ) {
          mark(targets, link);
          fields.push(link);
        }
      });
    }
    if (settings.hideAffiliates) {
      queryAll(scope, 'a[href]').forEach((link) => {
        const path = localLinkPath(link);
        if (
          isProfilePath(path) &&
          /\/affiliates\/?$/.test(path) &&
          !link.closest(
            `${bio}, ${bioTranslation}, [data-testid="UserUrl"], [data-profile-field="website"], :is(div, span):has(> svg[data-icon="icon-link"])`,
          )
        ) {
          hideElement(link);
        }
      });
    }
    compactWrappers(scope, fields, targets);
  }
}

export function hideNumericText(container: Element, targets: Targets): void {
  const candidates = queryAll(
    container,
    '[data-testid="app-text-transition-container"], [data-count], span',
  );
  for (const candidate of candidates) {
    // Never hide the action button, icon, or its accessible name along with the count.
    if (candidate.querySelector('svg, button, a')) {
      continue;
    }
    const text = candidate.textContent?.trim() ?? '';
    if (
      /^[\p{N}][\p{N}\p{P}\p{Z}KkMmBb万億千]*$/u.test(text) &&
      text.length < 24
    ) {
      mark(targets, candidate);
    }
  }
}
