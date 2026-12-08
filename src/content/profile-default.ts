import type { ProfileDefaultPage, Settings } from '../shared/settings.ts';
import type { PageContext } from './page-context.ts';
import { isProfilePath, primaryColumn, queryAll } from './selectors.ts';

type Menu = {
  trigger: HTMLElement;
  before: Set<Element>;
  popup: HTMLElement | null;
};

type Attempt = {
  root: string;
  choice: Exclude<ProfileDefaultPage, 'default'>;
  deadline: number;
  lastAction: number;
  expected: URL | null;
  waiting: boolean;
  menu: Menu | null;
};

const path = (url: URL) => url.pathname.replace(/\/$/, '').toLowerCase();
const profile = (pathname: string) =>
  isProfilePath(pathname) ? pathname.split('/')[1]!.toLowerCase() : null;

function visible(element: Element): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    !element.closest(
      '[hidden], [inert], [aria-hidden="true"], [data-state="closed"]',
    ) &&
    element.checkVisibility({ checkVisibilityCSS: true })
  );
}

function name(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll('[aria-hidden="true"]')
    .forEach((node) => node.remove());
  return (element.getAttribute('aria-label') ?? copy.textContent ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function link(element: Element): URL | null {
  const href = element.getAttribute('href');
  if (!href) {
    return null;
  }
  try {
    const url = new URL(href, location.href);
    return url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

function matches(url: URL, destination: URL): boolean {
  return (
    url.origin === destination.origin &&
    path(url) === path(destination) &&
    (destination.searchParams.get('filter') !== 'photo' ||
      url.searchParams.get('filter') === 'photo')
  );
}

const menus = (document: Document) =>
  queryAll(document, '[role="menu"]').filter(visible);

// Choose an initial view through X's own controls. Never change hrefs, history,
// or location: the native router must perform every successful transition.
export class ProfileDefaultController {
  private settings: Settings | null = null;
  private visited: string | null | undefined;
  private attempt: Attempt | null = null;
  private timer: number | null = null;
  private activating = false;
  private blocked = false;
  private guardedDestination: URL | null = null;

  constructor(private refresh: () => void) {
    const initial = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    if (initial?.type === 'back_forward') {
      this.visited = profile(location.pathname);
    }
    window.navigation?.addEventListener('navigate', this.navigate);
    window.addEventListener('pageshow', this.pageshow);
    document.addEventListener('pointerdown', this.interact, true);
    document.addEventListener('keydown', this.interact, true);
  }

  configure(settings: Settings): void {
    if (
      this.settings &&
      (settings.enabled !== this.settings.enabled ||
        settings.profileDefaultPage !== this.settings.profileDefaultPage)
    ) {
      this.clear();
    }
    this.settings = settings;
  }

  private interact = (event: Event): void => {
    if (event.isTrusted) {
      // A real interaction takes ownership of any open menu immediately.
      this.guardedDestination = null;
      this.clear(false);
      if (!this.settings) {
        this.visited = profile(location.pathname);
      }
    }
  };

  private pageshow = (event: PageTransitionEvent): void => {
    if (event.persisted) {
      this.guardedDestination = null;
      this.clear(false);
      this.visited = profile(location.pathname);
    }
  };

  private navigate = (event: NavigateEvent): void => {
    const destination = new URL(event.destination.url);
    if (event.navigationType === 'traverse') {
      this.guardedDestination = null;
      this.clear();
      this.visited = profile(destination.pathname);
      return;
    }
    const attempt = this.attempt;
    // A native router's delayed fallback can outlive the five-second attempt,
    // or arrive after Pause. Retain its destination until real input takes over.
    // Browser-initiated reloads and explicit navigation remain user-controlled.
    const lateFallback =
      this.guardedDestination &&
      matches(destination, this.guardedDestination) &&
      !event.userInitiated;
    if (
      !event.destination.sameDocument &&
      (attempt?.expected || lateFallback)
    ) {
      if (event.cancelable) {
        event.preventDefault();
      }
      this.blocked = true;
      if (!this.activating) {
        this.clear();
      }
    } else if (attempt?.expected && !matches(destination, attempt.expected)) {
      this.clear();
    }
  };

  private popup(menu: Menu): HTMLElement | null {
    if (menu.popup?.isConnected && visible(menu.popup)) {
      return menu.popup;
    }
    const candidates = menus(document).filter((popup) => {
      const controls = menu.trigger.getAttribute('aria-controls')?.split(/\s+/);
      const labelled = popup.getAttribute('aria-labelledby')?.split(/\s+/);
      if (controls?.length) {
        return !!popup.id && controls.includes(popup.id);
      }
      if (labelled?.length) {
        return !!menu.trigger.id && labelled.includes(menu.trigger.id);
      }
      return (
        menu.trigger.getAttribute('aria-expanded') === 'true' &&
        !menu.before.has(popup)
      );
    });
    menu.popup = candidates.length === 1 ? candidates[0]! : null;
    return menu.popup;
  }

  clear(closeMenu = true): void {
    const menu = this.attempt?.menu;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    this.timer = null;
    if (closeMenu && menu) {
      const popup = this.popup(menu);
      if (popup) {
        popup.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    }
    this.attempt = null;
  }

  dispose(): void {
    this.clear();
    window.navigation?.removeEventListener('navigate', this.navigate);
    window.removeEventListener('pageshow', this.pageshow);
    document.removeEventListener('pointerdown', this.interact, true);
    document.removeEventListener('keydown', this.interact, true);
  }

  private activate(
    element: HTMLElement,
    destination: URL,
    menuTrigger = false,
  ): void {
    const attempt = this.attempt;
    if (
      !attempt ||
      !window.navigation ||
      !visible(element) ||
      element.matches(':disabled, [aria-disabled="true"]') ||
      performance.now() - attempt.lastAction < 250
    ) {
      return;
    }
    attempt.lastAction = performance.now();
    attempt.expected = destination;
    if (!menuTrigger) {
      this.guardedDestination = destination;
    }
    this.blocked = false;
    this.activating = true;
    try {
      if (menuTrigger) {
        // Some native menus open on pointerdown rather than click. Dispatch the
        // normal mouse sequence so both kinds of trigger receive their event.
        for (const type of [
          'pointerdown',
          'mousedown',
          'pointerup',
          'mouseup',
        ]) {
          const options = {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: window,
            detail: type.startsWith('pointer') ? 0 : 1,
            button: 0,
            buttons: type.endsWith('down') ? 1 : 0,
          };
          element.dispatchEvent(
            type.startsWith('pointer')
              ? new PointerEvent(type, {
                  ...options,
                  pointerId: 1,
                  pointerType: 'mouse',
                  isPrimary: true,
                })
              : new MouseEvent(type, options),
          );
          if (this.attempt !== attempt) {
            return;
          }
        }
      }
      const click = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        // A zero-detail click is keyboard activation for native menu libraries.
        detail: 1,
        button: 0,
      });
      element.dispatchEvent(click);
      attempt.waiting = !menuTrigger && !this.blocked;
      // Only an unhydrated anchor's browser default merits another attempt.
      // A handled click that explicitly requested a document load has failed.
      if (
        this.blocked &&
        (click.defaultPrevented || !(element instanceof HTMLAnchorElement))
      ) {
        this.clear();
      }
    } finally {
      this.activating = false;
    }
  }

  private selectMenu(
    trigger: HTMLElement,
    destination: URL,
    label: 'all' | 'photos',
  ): void {
    const attempt = this.attempt!;
    let menu = attempt.menu;
    if (!menu || menu.trigger !== trigger) {
      if (
        menus(document).length ||
        trigger.getAttribute('aria-expanded') === 'true'
      ) {
        this.clear(false);
        return;
      }
      menu = { trigger, before: new Set(menus(document)), popup: null };
      attempt.menu = menu;
    }
    const popup = this.popup(menu);
    if (popup) {
      const item = queryAll(popup, '[role^="menuitem"], a[href], button')
        .filter(visible)
        .find((element) => {
          const url = link(element);
          return url ? matches(url, destination) : name(element) === label;
        });
      if (item) {
        this.activate(item, destination);
      }
    } else if (trigger.getAttribute('aria-expanded') !== 'true') {
      this.activate(trigger, new URL(location.href), true);
    }
  }

  reconcile(document: Document, page: PageContext): void {
    if (!this.settings) {
      return;
    }
    if (page.modalOpen) {
      this.clear();
      this.visited = profile(page.pathname);
      return;
    }
    const url = new URL(location.href);
    const current = profile(url.pathname);
    if (current !== this.visited) {
      this.clear();
      this.visited = current;
      if (
        current &&
        this.settings.enabled &&
        this.settings.profileDefaultPage !== 'default' &&
        /^\/[\w]{1,15}\/?$/.test(url.pathname) &&
        !url.searchParams.has('filter') &&
        !url.hash &&
        window.navigation &&
        !menus(document).length
      ) {
        this.attempt = {
          root: url.pathname.replace(/\/$/, ''),
          choice: this.settings.profileDefaultPage,
          deadline: performance.now() + 5000,
          lastAction: -Infinity,
          expected: null,
          waiting: false,
          menu: null,
        };
      }
    }
    const attempt = this.attempt;
    if (!attempt || this.activating) {
      return;
    }
    if (performance.now() >= attempt.deadline) {
      this.clear();
      return;
    }
    if (this.timer === null) {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        this.refresh();
      }, 100);
    }
    const destination = new URL(
      attempt.root +
        (attempt.choice === 'all' ? '/all' : '/media?filter=photo'),
      location.origin,
    );
    const root = attempt.root.toLowerCase();
    if (path(url) !== root && path(url) !== path(destination)) {
      this.clear();
      return;
    }
    const primary = primaryColumn(document);
    const tablist =
      primary &&
      queryAll(primary, '[role="tablist"]')
        .filter(visible)
        .find(
          (list) =>
            !list.closest(
              'article, aside, dialog, [role="dialog"], [role="menu"], form',
            ) &&
            queryAll(list, 'a[href]').some((element) => {
              const target = link(element);
              return target && profile(target.pathname) === current;
            }),
        );
    if (!tablist) {
      return;
    }
    const tabs = queryAll(tablist, '[role="tab"]').filter(visible);
    const selected = tabs.find(
      (tab) => tab.getAttribute('aria-selected') === 'true',
    );
    const selectedName = selected && name(selected);
    const mediaSelected =
      !!selected &&
      ([
        'media',
        'photos',
        'videos',
        'mediamedia',
        'photosphotos',
        'videosvideos',
      ].includes(selectedName!) ||
        (link(selected) && path(link(selected)!) === root + '/media'));
    const postsSelected =
      !!selected &&
      (['posts', 'all', 'postsall', 'postsposts', 'allall'].includes(
        selectedName!,
      ) ||
        (link(selected) && path(link(selected)!) === root + '/all'));
    if (
      matches(url, destination) &&
      (attempt.choice === 'all' ? postsSelected : mediaSelected)
    ) {
      this.clear();
      return;
    }
    if (attempt.waiting) {
      if (!attempt.expected || !matches(url, attempt.expected)) {
        return;
      }
      attempt.waiting = false;
      attempt.menu = null;
    }
    const direct = tabs.find((tab) => {
      const target = link(tab);
      return target && matches(target, destination);
    });
    if (direct) {
      this.activate(direct, destination);
    } else if (attempt.choice === 'photos' && path(url) === root) {
      const media = tabs.find((tab) => {
        const target = link(tab);
        return target && path(target) === root + '/media';
      });
      if (media) {
        this.activate(media, link(media)!);
      }
    } else if (
      selected &&
      selected.matches('[aria-haspopup="menu"]') &&
      (attempt.choice === 'all' ? postsSelected : mediaSelected)
    ) {
      this.selectMenu(selected, destination, attempt.choice);
    }
  }
}
