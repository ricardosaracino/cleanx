import { attribute, mark, type Targets } from './effects.ts';
import { queryAll } from './selectors.ts';

const avatar =
  '.x-avatar, [data-slot="xds-avatar"], [data-testid^="UserAvatar"], img';
const badge =
  '[data-testid="icon-badge"], [data-testid="unread-badge"], [data-unread-count], [aria-live], .bg-btn-brand, svg + div[aria-label]';
const popup = '[role="menu"], [role="dialog"], [role="tooltip"]';

function labelControl(
  control: Element,
  account: boolean,
  targets: Targets,
): void {
  if (control.closest(popup)) {
    return;
  }
  const symbol =
    (account ? control.querySelector(avatar) : null) ??
    control.querySelector(`svg, ${avatar}`);
  // Unknown text-only actions must not become empty, unrecognizable controls.
  if (!symbol) {
    return;
  }
  const labels: Element[] = [];
  const text: string[] = [];
  const collect = (parent: Element): void => {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        text.push(node.textContent.trim());
        mark(targets, parent, 'nav-text-host');
      } else if (node instanceof Element) {
        if (node.matches(popup) || node.matches(badge)) {
          continue;
        }
        if (node === symbol) {
          continue;
        }
        if (node.contains(symbol) || node.querySelector(badge)) {
          collect(node);
        } else if (node.textContent?.trim() || account) {
          labels.push(node);
          text.push(node.textContent?.trim() ?? '');
        }
      }
    }
  };
  collect(control);
  if (!labels.length && !text.length) {
    return;
  }
  mark(targets, control, 'nav-control');
  mark(targets, symbol, 'nav-symbol');
  for (const label of labels) {
    mark(targets, label, 'nav-label');
  }
  // Preserve native accessible names. If the visible text is the only name,
  // own an aria-label until labels return, including updates made by X's renderer.
  const nativeName = control.getAttribute('aria-label');
  const ourName = control.getAttribute('data-cleanx-accessible-name');
  const name = text.join(' ').replace(/\s+/g, ' ').trim();
  if (
    name &&
    !control.hasAttribute('aria-labelledby') &&
    (!nativeName || nativeName === ourName)
  ) {
    attribute(targets, control, 'aria-label', name);
    attribute(targets, control, 'data-cleanx-accessible-name', name);
  }
}

export function navigationLabelTargets(
  nav: Element,
  account: Element | null | undefined,
  targets: Targets,
): void {
  const rail = nav.closest('[data-rail-overflow]') ?? nav.parentElement ?? nav;
  for (const control of queryAll(
    rail,
    'a, button, [role="button"], [role="link"]',
  )) {
    if (
      control === account ||
      control.closest('h1') ||
      control.matches(
        '[data-testid="SideNav_NewTweet_Button"], #sidebar-compose-post',
      ) ||
      control.querySelector('svg[data-icon="icon-logo-x"]')
    ) {
      continue;
    }
    labelControl(control, false, targets);
  }
  if (account) {
    labelControl(account, true, targets);
  }
}
