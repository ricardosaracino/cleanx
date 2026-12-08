import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import type { PageContext } from './page-context.ts';
import {
  allowsContentWidth,
  allowsMinimalLayout,
  queryAll,
  selectors,
} from './selectors.ts';

const landmarks = [
  'header',
  '[data-page-header]',
  '[data-testid="TopNavBar"]',
  '[data-testid="profile-header"]',
  '[data-testid="UserProfileHeader_Items"]',
  selectors.modernProfile,
  '[role="tablist"]',
  '[role="feed"]',
  '[role="region"]',
  '[data-testid="cellInnerDiv"]',
  '[data-testid="notification"]',
  '[data-testid="UserCell"]',
  'article',
  'li[data-index]',
].join(',');
const isolated =
  'article, aside, dialog, [role="dialog"], [role="menu"], [role="tooltip"], [data-testid="HoverCard"], [data-slot*="hover-card"]';
const loading = '[role="progressbar"], [role="status"]';
const componentLoading = `${isolated}, ${selectors.sidebar}, button, [role="button"], a, video, [data-testid="videoPlayer"], [data-testid="tweetPhoto"], [data-testid="card.wrapper"]`;

// Return the containers outside the outermost indicator, never the glyph or
// its fixed-size status box. Also used before a classic primaryColumn mounts.
export function pageLoadingContainers(root: Element): Element[] {
  const containers = new Set<Element>();
  for (const indicator of queryAll(root, loading)) {
    if (indicator.closest(componentLoading)) {
      continue;
    }
    let outer = indicator;
    for (
      let parent = indicator.parentElement;
      parent && parent !== root;
      parent = parent.parentElement
    ) {
      if (parent.matches(loading)) {
        outer = parent;
      }
    }
    if (outer.parentElement) {
      containers.add(outer.parentElement);
    }
  }
  return [...containers];
}

function expandPath(
  branch: Element | null,
  primary: Element,
  targets: Targets,
): void {
  for (; branch && branch !== primary; branch = branch.parentElement) {
    if (branch.matches('div, section, header, nav, ol, ul, li')) {
      mark(targets, branch, 'content-width');
    }
  }
}

export function contentWidthTargets(
  primary: Element,
  settings: Settings,
  targets: Targets,
  page: PageContext,
): void {
  const custom =
    settings.timelineWidth !== null && allowsContentWidth(page.pathname);
  const minimal = settings.minimalLayout && allowsMinimalLayout(page.pathname);
  if (!custom && !minimal) {
    return;
  }
  if (custom) {
    mark(targets, primary, 'primary');
    mark(
      targets,
      primary.closest('[class*="--x-main-column-width:"]'),
      'width-frame',
    );
    if (!minimal || innerWidth < 1100) {
      mark(targets, primary, 'width-native');
      mark(targets, primary.parentElement, 'width-layout');
      mark(targets, primary.closest('main'), 'width-root');
      if (primary.parentElement) {
        for (const sidebar of queryAll(
          primary.parentElement,
          selectors.sidebar,
        )) {
          mark(targets, sidebar, 'width-sidebar');
        }
      }
    }
  }
  // Expand only structural paths to page content. Never unset max-width on all
  // descendants: media, avatars, cards, and dialogs have their own sizing rules.
  for (const landmark of queryAll(primary, landmarks)) {
    if (landmark.parentElement?.closest(isolated)) {
      continue;
    }
    expandPath(
      landmark.matches('article') ? landmark.parentElement : landmark,
      primary,
      targets,
    );
  }
  // A route can contain only a loader before its header/feed mounts. Expand
  // its containing column now, keeping the indicator and its animation intact.
  for (const container of pageLoadingContainers(primary)) {
    expandPath(container, primary, targets);
  }
}
