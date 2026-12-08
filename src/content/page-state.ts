import { pageLoadingContainers } from './content-width.ts';
import { attribute, Effects, type Targets } from './effects.ts';
import { PageContextController } from './page-context.ts';
import {
  allowsContentWidth,
  allowsMinimalLayout,
  isHome,
  isProfileContent,
  isSearch,
  pageShell,
  primaryColumn,
  queryAll,
} from './selectors.ts';

// Layout markers follow the rendered background page, including while a modal
// owns the URL. Existing CSS also covers replacement elements before inspection.
export class PageState {
  private effects = new Effects();
  private shells = new Set<Element>();
  private classicWrappers = new Map<Element, Element>();
  readonly context: PageContextController;

  constructor(refresh: () => void) {
    this.context = new PageContextController(refresh);
  }

  private rememberPath(branch: Element | null, main: Element): void {
    for (; branch && branch !== main; branch = branch.parentElement) {
      if (branch.matches('div')) {
        this.classicWrappers.set(branch, main);
      }
    }
  }

  update(document: Document): void {
    const targets: Targets = new Map();
    if (document.documentElement) {
      const path = this.context.resolve(document).pathname;
      const route = [
        allowsContentWidth(path) && 'content',
        allowsMinimalLayout(path) && 'minimal',
        isHome(path) && 'home',
        isSearch(path) && 'search',
        isProfileContent(path) && 'profile',
      ]
        .filter(Boolean)
        .join(' ');
      attribute(targets, document.documentElement, 'data-cleanx-route', route);
    }
    const primary = primaryColumn(document);
    if (primary?.matches('main') && primary.parentElement) {
      this.shells.add(primary.parentElement);
    }
    for (const main of queryAll(document, pageShell.classicMain)) {
      if (main.closest('dialog, [role="dialog"], [role="menu"]')) {
        continue;
      }
      if (primary && main.contains(primary)) {
        this.rememberPath(primary.parentElement, main);
      } else {
        for (const container of pageLoadingContainers(main)) {
          this.rememberPath(container, main);
        }
      }
    }
    // X can remove the column while retaining its narrower route wrappers.
    // Keep those wrappers sized during the gap, and forget replaced branches.
    for (const [wrapper, main] of this.classicWrappers) {
      if (
        main.isConnected &&
        main.matches(pageShell.classicMain) &&
        main.contains(wrapper) &&
        !wrapper.closest(
          '[data-testid="primaryColumn"], article, aside, dialog, [role="dialog"], [role="menu"]',
        )
      ) {
        attribute(targets, wrapper, 'data-cleanx-classic-wrapper', '');
      } else {
        this.classicWrappers.delete(wrapper);
      }
    }
    for (const shell of this.shells) {
      if (
        shell.isConnected &&
        !shell.closest('dialog, [role="dialog"], [role="menu"]')
      ) {
        attribute(targets, shell, 'data-cleanx-shell', '');
      } else {
        this.shells.delete(shell);
      }
    }
    this.effects.apply(targets);
  }

  clear(): void {
    this.effects.clear();
    this.shells.clear();
    this.classicWrappers.clear();
  }
}
