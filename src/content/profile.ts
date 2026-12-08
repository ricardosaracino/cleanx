import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import { localLinkPath, profileScopes, queryAll } from './selectors.ts';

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
      'hideBio',
      'hideProfessionalCategory',
      'hideLocation',
      'hideWebsite',
      'hideMutualFollowers',
      'hideFollowCount',
    ].some((key) => settings[key as keyof Settings])
  ) {
    return;
  }
  for (const scope of profileScopes(document, page.pathname)) {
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
