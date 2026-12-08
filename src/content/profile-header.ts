import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import {
  isProfileContent,
  primaryColumn,
  queryAll,
  selectors,
} from './selectors.ts';

function profileHeaderTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
  page: PageContext,
): Element | null {
  if (
    !settings.minimalLayout ||
    innerWidth < 1100 ||
    !isProfileContent(page.pathname)
  ) {
    return null;
  }
  const primary = primaryColumn(document);
  if (!primary) {
    return null;
  }
  const profileBody = `${selectors.modernProfile}, [data-testid="profile-header"], [data-testid="UserProfileHeader_Items"], [data-testid="UserDescription"]`;
  let header = queryAll(
    primary,
    'header[data-page-header], :scope > [data-page-header], :scope > div.sticky, :scope > div > [data-page-header], :scope > div > div:has([data-testid="TopNavBar"]), :scope > div > div:has(> [role="heading"])',
  ).find(
    (el) =>
      !el.closest(
        `article, [data-testid="UserCell"], dialog, [role="dialog"], ${profileBody}`,
      ) &&
      !el.querySelector(profileBody) &&
      (!!el.querySelector(
        '[role="heading"], h1, h2, [data-testid="TopNavBar"]',
      ) ||
        (!!el.querySelector('[aria-label="Back" i]') &&
          !!el.querySelector(
            '[data-testid$="-follow"], [data-testid$="-unfollow"]',
          ))) &&
      el.getClientRects().length > 0,
  );
  if (!header) {
    return null;
  }
  // Pin the outer header-only wrapper, otherwise a short classic wrapper clips
  // its sticky child as soon as scrolling starts. Keep native controls intact.
  while (
    header.parentElement &&
    header.parentElement !== primary &&
    [...header.parentElement.childNodes].every(
      (node) =>
        node === header ||
        node.nodeType === Node.COMMENT_NODE ||
        (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()),
    )
  ) {
    header = header.parentElement;
  }
  mark(targets, header, 'profile-header');
  for (const search of queryAll(
    header,
    '[data-testid="SearchProfile"], [data-testid="ProfileSearchButton"], button:has(svg[data-icon="icon-search"]), [role="button"]:has(svg[data-icon="icon-search"]), button[aria-label="Search" i], [role="button"][aria-label="Search" i], button[aria-label="Search profile" i], [role="button"][aria-label="Search profile" i]',
  )) {
    mark(targets, search, 'profile-search');
  }
  return header;
}

const owned = '[data-cleanx-profile-actions]';
const controls = 'button, a, [role="button"]';
const excluded = `article, [data-testid="tweet"], [data-testid="UserCell"], form, [contenteditable="true"], [role="dialog"], [role="menu"], [role="tooltip"], ${selectors.hoverCards}, [data-slot="xds-popover-surface"], [data-slot="xds-popover-content"], ${owned}`;
const popupSelector =
  '[role="menu"], [role="dialog"]:not([aria-modal="true"]), [data-slot="xds-popover-surface"], [data-slot="xds-popover-content"]';
type Action = 'message' | 'notifications';
type Shortcut = {
  button: HTMLButtonElement;
  source: HTMLElement;
  icon: string;
};

function visible(element: Element): boolean {
  return (
    element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]')
  );
}

function action(element: Element): Action | null {
  const id = element.getAttribute('data-testid') ?? '';
  const label = element.getAttribute('aria-label') ?? '';
  if (
    id === 'sendDMFromProfile' ||
    /^message(?: @?[\w]+)?$/i.test(label) ||
    element.querySelector(
      'svg[data-icon="icon-envelope"], svg[data-icon="icon-mail"], svg[data-icon="icon-message"], use[href="#icon-envelope"], use[href="#icon-mail"]',
    )
  ) {
    return 'message';
  }
  if (
    /^(notifications|notificationButton|notifyOn|notifyOff)$/.test(id) ||
    /^(turn (on|off) (?:post )?notifications|notify|account notifications|post notifications)/i.test(
      label,
    ) ||
    element.querySelector(
      'svg[data-icon="icon-bell"], svg[data-icon="icon-bell-plus"], svg[data-icon="icon-bell-check"], svg[data-icon="icon-bell-filled"], use[href="#icon-bell"], use[href="#icon-bell-plus"], use[href="#icon-bell-check"]',
    )
  ) {
    return 'notifications';
  }
  return null;
}

function setAttribute(
  element: Element,
  name: string,
  value: string | null,
): void {
  if (element.getAttribute(name) === value) {
    return;
  }
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

// X retains ownership of its controls. Our buttons mirror their presentation and
// activate the current native node, including after React replaces that node.
export class ProfileHeaderController {
  private group: HTMLSpanElement | null = null;
  private follow: HTMLElement | null = null;
  private header: Element | null = null;
  private shortcuts = new Map<Action, Shortcut>();
  private observer: ResizeObserver;
  private frame: number | null = null;
  private route = '';
  private modalOpen = false;
  private identity = '';
  private stale: {
    follow: HTMLElement | null;
    identity: string;
    sources: HTMLElement[];
  } | null = null;
  private popup: {
    source: HTMLElement;
    button: HTMLButtonElement;
    previous: Set<Element>;
    until: number;
    element: Element | null;
  } | null = null;

  constructor(
    private schedule: () => void,
    private scheduleLayout: () => void,
  ) {
    this.observer = new ResizeObserver(this.refresh);
  }

  private refresh = (): void => {
    if (this.frame === null) {
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.syncVisibility();
        this.scheduleLayout();
      });
    }
  };

  reconcile(
    document: Document,
    settings: Settings,
    targets: Targets,
    page: PageContext,
  ): void {
    this.modalOpen = page.modalOpen;
    const header = profileHeaderTargets(document, settings, targets, page);
    const primary = primaryColumn(document);
    if (!header || !primary) {
      this.clear();
      return;
    }
    // Native modals make their background inert/aria-hidden. Keep the existing
    // shortcut geometry without rebinding or activating those background actions.
    if (page.modalOpen && header === this.header && this.follow?.isConnected) {
      return;
    }
    const follow = queryAll(header, controls).find(
      (el) =>
        !el.closest(owned) &&
        (/-(follow|unfollow)$/.test(el.getAttribute('data-testid') ?? '') ||
          /^(follow|following|requested|pending|unfollow)$/i.test(
            el.textContent?.trim() ?? '',
          )),
    ) as HTMLElement | undefined;
    const sources = queryAll(primary, controls).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !header.contains(el) &&
        !el.closest(excluded) &&
        !!action(el) &&
        visible(el),
    );
    const route = page.pathname.split('/')[1]?.toLowerCase() ?? '';
    const identity = `${follow?.getAttribute('data-testid') ?? ''}:${header.querySelector('h1, h2, [role="heading"]')?.textContent ?? ''}`;
    if (this.route && this.route !== route) {
      this.stale = {
        follow: this.follow,
        identity: this.identity,
        sources: [...this.shortcuts.values()].map(
          (shortcut) => shortcut.source,
        ),
      };
      this.removeGroup();
    }
    this.route = route;
    this.identity = identity;
    // History can change before React renders the next account. Never leave a
    // shortcut bound to the previous account during that gap.
    if (
      this.stale &&
      follow === this.stale.follow &&
      identity === this.stale.identity &&
      sources.every((source) => this.stale!.sources.includes(source))
    ) {
      return;
    }
    this.stale = null;
    if (!follow) {
      this.removeGroup();
      return;
    }
    if (
      follow !== this.follow ||
      !this.group?.isConnected ||
      this.group.nextElementSibling !== follow
    ) {
      this.removeGroup();
      this.follow = follow;
      this.header = header;
      this.group = document.createElement('span');
      this.group.setAttribute('data-cleanx-profile-actions', '');
      follow.before(this.group);
      this.observer.observe(follow);
      this.observer.observe(header);
      document.addEventListener('scroll', this.refresh, {
        capture: true,
        passive: true,
      });
      document.addEventListener('transitionend', this.refresh, true);
      document.addEventListener('transitionrun', this.refresh, true);
      document.addEventListener('animationend', this.refresh, true);
      document.addEventListener('animationstart', this.refresh, true);
    }
    for (const kind of ['message', 'notifications'] as const) {
      const existing = queryAll(header, controls).some(
        (el) => !el.closest(owned) && action(el) === kind,
      );
      const source = existing
        ? undefined
        : sources.find((el) => action(el) === kind);
      let shortcut = this.shortcuts.get(kind);
      if (!source) {
        shortcut?.button.remove();
        this.shortcuts.delete(kind);
        continue;
      }
      if (!shortcut) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('data-cleanx-profile-action', kind);
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.activate(kind);
        });
        shortcut = { button, source, icon: '' };
        this.shortcuts.set(kind, shortcut);
      }
      shortcut.source = source;
      this.syncShortcut(shortcut, kind);
      const next =
        kind === 'message'
          ? (this.shortcuts.get('notifications')?.button ?? null)
          : null;
      if (
        shortcut.button.parentElement !== this.group ||
        shortcut.button.nextElementSibling !== next
      ) {
        this.group!.insertBefore(shortcut.button, next);
      }
    }
    this.syncVisibility();
    this.reconcilePopup(document, targets);
  }

  private syncShortcut(shortcut: Shortcut, kind: Action): void {
    const { source, button } = shortcut;
    const labelled = (source.getAttribute('aria-labelledby') ?? '')
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
    const label =
      source.getAttribute('aria-label') ||
      labelled ||
      source.textContent?.trim() ||
      (kind === 'message' ? 'Message' : 'Notifications');
    setAttribute(button, 'aria-label', label);
    setAttribute(button, 'title', source.getAttribute('title') || label);
    for (const name of [
      'aria-pressed',
      'aria-expanded',
      'aria-haspopup',
      'aria-controls',
      'aria-disabled',
    ]) {
      setAttribute(button, name, source.getAttribute(name));
    }
    const disabled = source.matches(
      ':disabled, [disabled], [aria-disabled="true"]',
    );
    if (button.disabled !== disabled) {
      button.disabled = disabled;
    }
    const svg = source.querySelector('svg');
    const signature = svg?.outerHTML ?? label;
    if (shortcut.icon !== signature) {
      shortcut.icon = signature;
      if (svg) {
        const clone = svg.cloneNode(true) as SVGElement;
        for (const node of [clone, ...queryAll(clone, '*')]) {
          for (const name of node.getAttributeNames()) {
            if (
              /^(id|tabindex|aria-labelledby|aria-describedby|data-testid|on.*)$/.test(
                name,
              ) ||
              name.startsWith('data-cleanx-')
            ) {
              node.removeAttribute(name);
            }
          }
        }
        clone.setAttribute('aria-hidden', 'true');
        button.replaceChildren(clone);
      } else {
        button.textContent = kind === 'message' ? 'Message' : 'Notifications';
      }
    }
  }

  private syncVisibility(): void {
    if (this.modalOpen || !this.group || !this.follow) {
      return;
    }
    const hidden = !this.shortcuts.size || !visible(this.follow);
    if (this.group.hidden !== hidden) {
      this.group.hidden = hidden;
    }
    const opacity = getComputedStyle(this.follow).opacity;
    if (this.group.style.opacity !== opacity) {
      this.group.style.opacity = opacity;
    }
    // Follow can fade in via CSS before another DOM mutation occurs. Sample only
    // while its native animation is running; idle headers do not poll or write.
    for (
      let node: Element | null = this.follow;
      node;
      node = node.parentElement
    ) {
      if (
        node
          .getAnimations()
          .some((animation) => animation.playState === 'running')
      ) {
        this.refresh();
        break;
      }
      if (node === this.header) {
        break;
      }
    }
  }

  private activate(kind: Action): void {
    const shortcut = this.shortcuts.get(kind);
    if (
      this.modalOpen ||
      !shortcut ||
      !shortcut.source.isConnected ||
      this.route !== location.pathname.split('/')[1]?.toLowerCase() ||
      !this.follow ||
      !visible(this.follow) ||
      !visible(shortcut.source) ||
      shortcut.source.matches(':disabled, [disabled], [aria-disabled="true"]')
    ) {
      this.schedule();
      return;
    }
    if (kind === 'notifications') {
      this.clearPopup();
      this.popup = {
        source: shortcut.source,
        button: shortcut.button,
        previous: new Set(queryAll(document, popupSelector).filter(visible)),
        until: performance.now() + 1000,
        element: null,
      };
    }
    shortcut.source.click();
    this.schedule();
  }

  private reconcilePopup(document: Document, targets: Targets): void {
    const popup = this.popup;
    if (!popup) {
      return;
    }
    if (
      !popup.source.isConnected ||
      !popup.button.isConnected ||
      popup.source.getAttribute('aria-expanded') === 'false' ||
      (!popup.element && performance.now() > popup.until)
    ) {
      this.clearPopup();
      return;
    }
    if (!popup.element) {
      const controlled = document.getElementById(
        popup.source.getAttribute('aria-controls') ?? '',
      );
      popup.element =
        controlled?.matches(popupSelector) && visible(controlled)
          ? controlled
          : (queryAll(document, '[role="menu"]').find(
              (el) =>
                popup.source.matches(
                  '[aria-haspopup="menu"], [aria-haspopup="true"]',
                ) &&
                visible(el) &&
                !popup.previous.has(el),
            ) ?? null);
      if (popup.element) {
        this.observer.observe(popup.element);
      }
    }
    if (popup.element?.isConnected && visible(popup.element)) {
      mark(targets, popup.element, 'profile-popup');
    } else if (popup.element) {
      this.clearPopup();
    }
  }

  private clearPopup(): void {
    if (this.popup?.element) {
      this.observer.unobserve(this.popup.element);
    }
    this.popup = null;
  }

  // Native notification menus can be anchored to the off-screen source button.
  // Translate only the menu opened by our shortcut, retaining native handlers,
  // focus management, transforms and layout. The stylesheet is owned by CleanX.
  styles(): string {
    const popup = this.popup;
    if (!popup?.element?.isConnected || !popup.button.isConnected) {
      return '';
    }
    const menu = popup.element.getBoundingClientRect();
    const anchor = popup.button.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(anchor.right - menu.width, innerWidth - menu.width - 8),
    );
    const top = Math.max(
      8,
      Math.min(anchor.bottom + 4, innerHeight - menu.height - 8),
    );
    const translation = getComputedStyle(popup.element).translate.split(' ');
    const pixels = (value: string | undefined, size: number) =>
      (parseFloat(value ?? '') || 0) * (value?.endsWith('%') ? size / 100 : 1);
    const x =
      Math.round((pixels(translation[0], menu.width) + left - menu.left) * 10) /
      10;
    const y =
      Math.round((pixels(translation[1], menu.height) + top - menu.top) * 10) /
      10;
    return `[data-cleanx-profile-popup]{translate:${x}px ${y}px!important}`;
  }

  private removeGroup(): void {
    this.observer.disconnect();
    document.removeEventListener('scroll', this.refresh, true);
    document.removeEventListener('transitionend', this.refresh, true);
    document.removeEventListener('transitionrun', this.refresh, true);
    document.removeEventListener('animationend', this.refresh, true);
    document.removeEventListener('animationstart', this.refresh, true);
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    this.group?.remove();
    this.group = null;
    this.follow = null;
    this.header = null;
    this.shortcuts.clear();
    this.popup = null;
  }

  clear(): void {
    this.removeGroup();
    this.route = '';
    this.identity = '';
    this.stale = null;
  }
}
