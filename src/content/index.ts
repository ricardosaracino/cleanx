import {
  countChanges,
  defaultSettings,
  loadSettings,
  type Settings,
  watchSettings,
} from '../shared/settings.ts';
import { Effects, type Targets } from './effects.ts';
import { grokSummaryTargets } from './grok.ts';
import { LayoutController } from './layout.ts';
import { navigationTargets } from './navigation.ts';
import { PageState } from './page-state.ts';
import { profileTargets } from './profile.ts';
import { ProfileDefaultController } from './profile-default.ts';
import { isHome, selectors } from './selectors.ts';
import { createStyles } from './styles.ts';
import { FollowingController, timelineTargets } from './timeline.ts';
import { TitleController } from './title.ts';

let settings = defaultSettings();
let active = false;
let observer: MutationObserver | null = null;
let generation = 0;
let pending: number | null = null;
let frame: number | null = null;
let style: HTMLStyleElement | null = null;
let layoutStyle: HTMLStyleElement | null = null;
let stopWatching: (() => void) | null = null;
let initialized = false;
let disposed = false;
const effects = new Effects();
const pageState = new PageState(routeChanged);
const layout = new LayoutController(scheduleLayout);
const following = new FollowingController();
const profileDefault = new ProfileDefaultController(schedule);
const title = new TitleController();

function ensureStyles(): void {
  for (const node of [style, layoutStyle]) {
    if (node && !node.isConnected && document.documentElement) {
      (document.head ?? document.documentElement).append(node);
    }
  }
}

function reconcile(): void {
  if (!active || disposed) {
    return;
  }
  if (!document.documentElement) {
    return;
  }
  pageState.update(document);
  const page = pageState.context.current;
  ensureStyles();
  const targets: Targets = new Map();
  navigationTargets(document, settings, targets, page);
  timelineTargets(document, settings, targets, page);
  profileTargets(document, settings, targets, page);
  grokSummaryTargets(document, settings, targets);
  effects.apply(targets);
  profileDefault.reconcile(document, page);
  scheduleLayout();
  if (settings.followingDefault && !page.modalOpen) {
    following.reconcile(document);
  }
  if (settings.hideTitleNotifications) {
    title.reconcile(document);
  }
}

function schedule(): void {
  if (active && !disposed && pending === null) {
    const token = generation;
    pending = token;
    queueMicrotask(() => {
      if (token !== generation) {
        return;
      }
      pending = null;
      reconcile();
    });
  }
}

function scheduleLayout(): void {
  if (!active || disposed || frame !== null) {
    return;
  }
  const token = generation;
  frame = requestAnimationFrame(() => {
    frame = null;
    if (!active || disposed || token !== generation) {
      return;
    }
    const css = layout.styles(document, settings, pageState.context.current);
    if (layoutStyle && layoutStyle.textContent !== css) {
      layoutStyle.textContent = css;
      // Measure once more after a changed width or navigation clearance applies.
      scheduleLayout();
    }
  });
}

function cancelWork(): void {
  generation++;
  pending = null;
  if (frame !== null) {
    cancelAnimationFrame(frame);
    frame = null;
  }
}

function routeChanged(): void {
  if (disposed) {
    return;
  }
  if (active) {
    pageState.update(document);
    ensureStyles();
    schedule();
  } else {
    pageState.context.resolve(document);
  }
  profileDefault.reconcile(document, pageState.context.current);
}

function stopEffects(): void {
  active = false;
  observer?.disconnect();
  observer = null;
  cancelWork();
  effects.clear();
  pageState.clear();
  layout.clear();
  title.clear(document);
  following.reset();
  profileDefault.clear();
  style?.remove();
  style = null;
  layoutStyle?.remove();
  layoutStyle = null;
}

function apply(next: Settings): void {
  if (disposed) {
    return;
  }
  if (settings.followingDefault !== next.followingDefault) {
    following.reset();
  }
  if (settings.hideTitleNotifications && !next.hideTitleNotifications) {
    title.clear(document);
  }
  profileDefault.configure(next);
  settings = next;
  pageState.context.resolve(document);
  profileDefault.reconcile(document, pageState.context.current);
  if (!settings.enabled || countChanges(settings) === 0) {
    stopEffects();
    return;
  }
  active = true;
  cancelWork();
  if (!style) {
    style = document.createElement('style');
    style.id = 'cleanx-styles';
  }
  if (!layoutStyle) {
    layoutStyle = document.createElement('style');
    layoutStyle.id = 'cleanx-layout-styles';
  }
  const baseStyles = createStyles(settings, chrome.runtime.getURL('fonts/'));
  if (style.textContent !== baseStyles) {
    style.textContent = baseStyles;
  }
  if (!observer) {
    observer = new MutationObserver((records) => {
      // Ignore our own attribute/style writes so effects never trigger a feedback loop.
      if (
        records.some(
          (record) =>
            record.target !== style &&
            record.target !== layoutStyle &&
            !(
              record.target instanceof Element &&
              record.target.closest('#cleanx-styles, #cleanx-layout-styles')
            ),
        )
      ) {
        schedule();
      }
    });
    observer.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'class',
        'style',
        'href',
        'id',
        'data-testid',
        'data-index',
        'data-icon',
        'data-slot',
        'data-engagement-action',
        'data-unread-count',
        'data-promoted',
        'role',
        'hidden',
        'aria-label',
        'aria-labelledby',
        'aria-controls',
        'aria-owns',
        'aria-haspopup',
        'aria-roledescription',
        'aria-selected',
        'aria-expanded',
        'aria-hidden',
        'aria-modal',
        'open',
        'd',
        'data-closed',
        'data-state',
        'data-expanded',
        'data-app-version',
        'data-page-header',
      ],
    });
  }
  reconcile();
}

function dispose(): void {
  disposed = true;
  stopEffects();
  pageState.context.dispose();
  profileDefault.dispose();
  stopWatching?.();
  window.removeEventListener('resize', schedule);
  window.removeEventListener('popstate', routeChanged);
  window.removeEventListener('hashchange', routeChanged);
  window.removeEventListener('pageshow', routeChanged);
  document.removeEventListener('pointerdown', userSelectsTab, true);
  window.navigation?.removeEventListener('currententrychange', routeChanged);
  window.navigation?.removeEventListener('navigatesuccess', routeChanged);
}

function userSelectsTab(event: Event): void {
  if (
    event.isTrusted &&
    isHome(location.pathname) &&
    event.target instanceof Element &&
    event.target.closest('[role="tab"]')?.closest(selectors.primary)
  ) {
    following.userSelected();
  }
}

// New tabs use saved preferences; already open tabs react to individual key changes.
stopWatching = watchSettings((next) => {
  initialized = true;
  apply(next);
}, dispose);
void loadSettings()
  .then((next) => {
    if (!initialized) {
      initialized = true;
      apply(next);
    }
  })
  .catch(dispose);
window.addEventListener('resize', schedule, { passive: true });
window.addEventListener('popstate', routeChanged);
window.addEventListener('hashchange', routeChanged);
window.addEventListener('pageshow', routeChanged);
window.navigation?.addEventListener('currententrychange', routeChanged);
window.navigation?.addEventListener('navigatesuccess', routeChanged);
document.addEventListener('pointerdown', userSelectsTab, true);
