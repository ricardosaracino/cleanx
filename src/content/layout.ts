import type { Settings } from '../shared/settings.ts';
import type { PageContext } from './page-context.ts';
import {
  allowsContentWidth,
  allowsMinimalLayout,
  primaryColumn,
  queryAll,
} from './selectors.ts';

// Measurements live in our stylesheet, never in inline styles on X's elements.
// Observe only the fixed controls: label expansion, fonts, and dock rerenders can
// change their size without a viewport resize or a DOM mutation.
export class LayoutController {
  private observer: ResizeObserver;
  private observed = new Set<Element>();
  private freeSpace = 0;
  private nativeStyles = '';

  constructor(schedule: () => void) {
    this.observer = new ResizeObserver(schedule);
  }

  styles(document: Document, settings: Settings, page: PageContext): string {
    const minimal =
      settings.minimalLayout &&
      allowsMinimalLayout(page.pathname) &&
      innerWidth >= 1100;
    const native =
      innerWidth >= 988
        ? document.querySelector('[data-cleanx-width-native]')
        : null;
    if (!minimal && !native) {
      if (
        settings.timelineWidth !== null &&
        innerWidth >= 988 &&
        allowsContentWidth(page.pathname) &&
        !primaryColumn(document)
      ) {
        return this.nativeStyles;
      }
      this.clear();
      return '';
    }
    const controls = queryAll(
      document,
      '[data-cleanx-nav-stack], [data-cleanx-nav-fixed], [data-cleanx-dock-launcher], [data-cleanx-compose], [data-cleanx-width-layout], [data-cleanx-width-root], [data-cleanx-width-frame], [data-cleanx-width-sidebar]',
    );
    const next = new Set(controls);
    for (const element of this.observed) {
      if (!next.has(element)) {
        this.observer.unobserve(element);
      }
    }
    for (const element of next) {
      if (!this.observed.has(element)) {
        this.observer.observe(element);
      }
    }
    this.observed = next;
    const visible = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        getComputedStyle(element).visibility !== 'hidden'
      );
    };
    if (native?.parentElement) {
      const parent = native.parentElement;
      const rect = parent.getBoundingClientRect();
      const style = getComputedStyle(parent);
      const px = (value: string) => parseFloat(value) || 0;
      // Classic X's inner flex row shrink-wraps its children. Measure its outer
      // main region so a previously clamped column can grow on a wider window.
      const main = native.closest('main');
      const boundary = main && main !== native ? main : parent;
      const bounds = boundary.getBoundingClientRect();
      const outerPadding =
        boundary === parent ? 0 : px(getComputedStyle(boundary).paddingRight);
      const sidebars = queryAll(parent, '[data-cleanx-width-sidebar]').filter(
        visible,
      );
      const reserved = sidebars.reduce((total, sidebar) => {
        const sidebarStyle = getComputedStyle(sidebar);
        return (
          total +
          sidebar.getBoundingClientRect().width +
          px(sidebarStyle.marginLeft) +
          px(sidebarStyle.marginRight)
        );
      }, 0);
      const available = Math.floor(
        Math.max(
          0,
          Math.min(bounds.right, document.documentElement.clientWidth) -
            Math.max(rect.left, bounds.left) -
            outerPadding -
            px(style.paddingLeft) -
            px(style.paddingRight) -
            reserved -
            px(style.columnGap) * sidebars.length,
        ),
      );
      this.nativeStyles = `@media(min-width:988px){html[data-cleanx-route~="content"]{--cleanx-available-width:${available}px}}`;
      return this.nativeStyles;
    }
    const navEnd = Math.max(
      0,
      ...queryAll(document, '[data-cleanx-nav-stack]')
        .filter(visible)
        .map((el) => el.getBoundingClientRect().right),
    );
    const compose = document.querySelector('[data-cleanx-compose]');
    const postWidth = compose?.getBoundingClientRect().width ?? 52;
    let bottom = 24;
    for (const dock of queryAll(document, '[data-cleanx-dock-launcher]').filter(
      visible,
    )) {
      const rect = dock.getBoundingClientRect();
      if (
        rect.right > innerWidth - 16 - postWidth - 12 &&
        rect.left < innerWidth &&
        rect.top >= innerHeight / 2 &&
        rect.bottom <= innerHeight
      ) {
        bottom = Math.max(bottom, innerHeight - rect.top + 12);
      }
    }
    const primary = primaryColumn(document);
    if (primary) {
      this.freeSpace = innerWidth - primary.getBoundingClientRect().right;
    }
    return `@media(min-width:1100px){html[data-cleanx-route~="minimal"]{--cleanx-nav-clearance:${Math.ceil(navEnd + 16)}px;--cleanx-search-visibility:${this.freeSpace >= 244 ? 'visible' : 'hidden'};--cleanx-trends-visibility:${this.freeSpace >= 332 ? 'visible' : 'hidden'}}html[data-cleanx-route~="minimal"] [data-cleanx-compose]{bottom:${Math.ceil(bottom)}px!important}}`;
  }

  clear(): void {
    this.observer.disconnect();
    this.observed.clear();
    this.freeSpace = 0;
    this.nativeStyles = '';
  }
}
