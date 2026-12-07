import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import { grokIcons } from './grok.ts';
import { queryAll } from './selectors.ts';

const grokIdentity = `${grokIcons}, [data-testid="GrokDrawerButton"], [data-grok-launcher], [aria-label="Grok" i], [aria-label="Open Grok" i], [aria-label="Ask Grok" i]`;
const windows = '[data-slot="xds-dock-window"], [data-testid="GrokDrawer"]';
const protectedContent =
  'main, article, nav, header[role="banner"], [data-rail-overflow], [role="menu"], [role="dialog"], [role="tooltip"]';

function isGrok(element: Element): boolean {
  return element.matches(grokIdentity) || !!element.querySelector(grokIdentity);
}

function isOpen(window: Element): boolean {
  if (
    window.matches(
      '[data-state="open"], [data-expanded="true"], [aria-expanded="true"]',
    )
  ) {
    return true;
  }
  if (
    window.matches(
      '[data-closed], [data-state="closed"], [aria-expanded="false"]',
    )
  ) {
    return false;
  }
  const header = window.querySelector('[data-testid="GrokDrawerHeader"]');
  return (
    !!window.querySelector(
      'textarea, [contenteditable="true"], [role="log"], [role="dialog"], [data-testid="GrokDrawerContent"], [data-slot="xds-dock-content"], [data-slot="xds-dock-body"], [aria-expanded="true"]',
    ) || (header?.querySelectorAll('button, [role="button"]').length ?? 0) > 1
  );
}

function floatingContainer(control: Element): Element | null {
  for (
    let node: Element | null = control;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const style = getComputedStyle(node);
    if (style.position !== 'fixed') {
      continue;
    }
    const rect = node.getBoundingClientRect();
    const width = rect.width || parseFloat(style.width);
    const height = rect.height || parseFloat(style.height);
    const right = parseFloat(style.right);
    const bottom = parseFloat(style.bottom);
    if (
      right >= 0 &&
      right <= 80 &&
      bottom >= 0 &&
      bottom <= 140 &&
      ((width > 0 && width <= 160 && height > 0 && height <= 160) ||
        node.hasAttribute('data-cleanx-dock-launcher'))
    ) {
      return node;
    }
    return null;
  }
  return null;
}

export function dockTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
): void {
  for (const window of queryAll(document, windows)) {
    if (isOpen(window)) {
      continue;
    }
    const legacy = window.matches('[data-testid="GrokDrawer"]');
    const launcher = window.querySelector(
      legacy
        ? '[data-testid="GrokDrawerHeader"]'
        : '[data-slot="xds-dock-launcher"]',
    );
    if (!launcher) {
      continue;
    }
    mark(targets, window, 'dock-launcher');
    if (settings.hideGrokDrawer && (legacy || isGrok(launcher))) {
      mark(targets, window);
    }
  }
  // Keep clearance for other collapsed dock controls as well as Grok.
  for (const launcher of queryAll(
    document,
    '[data-slot="xds-dock"] > button, [data-slot="xds-dock"] [data-slot="xds-dock-launcher"]',
  )) {
    if (!launcher.closest(windows) && !isOpen(launcher)) {
      mark(targets, launcher, 'dock-launcher');
    }
  }
  for (const identity of queryAll(document, grokIdentity)) {
    const control = identity.closest(
      'button, a, [role="button"], [data-slot="xds-dock-launcher"], [data-grok-launcher]',
    );
    if (!control || control.closest(windows)) {
      continue;
    }
    const launcher = control.closest(
      '[data-slot="xds-dock-launcher"], [data-grok-launcher]',
    );
    const dock = control.closest('[data-slot="xds-dock"]');
    if (
      isOpen(control) ||
      control.closest(
        '[data-slot="xds-dock-content"], [data-slot="xds-dock-body"]',
      )
    ) {
      continue;
    }
    if (!dock && control.closest(protectedContent)) {
      continue;
    }
    const target = launcher ?? (dock ? control : floatingContainer(control));
    if (target) {
      mark(targets, target, 'dock-launcher');
      if (settings.hideGrokDrawer) {
        mark(targets, target);
      }
    }
  }
}
