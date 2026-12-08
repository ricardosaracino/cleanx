import { primaryColumn, queryAll } from './selectors.ts';

export type PageContext = {
  pathname: string;
  modalOpen: boolean;
};

type Background = {
  pathname: string;
  primary: Element;
  content: Element | null;
};

// These routes can change before X mounts its modal. Keep the rendered page
// until the modal arrives or a standalone page replaces that page's content.
const modalRoute = (path: string) =>
  /^\/(?:compose\/(?:post|tweet)(?:\/|$)|settings\/profile(?:\/|$)|i\/flow(?:\/|$)|[^/]+\/status\/[^/]+\/(?:photo|video)\/)/.test(
    path,
  );

function hasModal(document: Document): boolean {
  return queryAll(
    document,
    'dialog:modal, [role="dialog"][aria-modal="true"], [role="dialog"][aria-labelledby="modal-header"]:not([aria-modal="false"]), [role="dialog"][data-slot="xds-modal-surface"]:not([aria-modal="false"])',
  ).some(
    (element) =>
      !element.closest(
        '[hidden], [aria-hidden="true"], [data-state="closed"]',
      ) && element.checkVisibility({ checkVisibilityCSS: true }),
  );
}

// Read-only route tracking is separate from CleanX's DOM effects, so pausing
// cannot lose the page behind an open composer. No X history state is modified.
export class PageContextController {
  current: PageContext = { pathname: location.pathname, modalOpen: false };
  private path = location.pathname;
  private page: Background | null = null;
  private previous: Background | null = null;
  private background: Background | null = null;
  private frame: number | null = null;

  constructor(private refresh: () => void) {}

  private capture(document: Document): Background | null {
    const primary = primaryColumn(document);
    return primary
      ? {
          pathname: location.pathname,
          primary,
          content: primary.firstElementChild,
        }
      : null;
  }

  private cancelSettlement(): void {
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  }

  private settle(document: Document): void {
    if (this.frame !== null) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      if (!hasModal(document)) {
        this.background = null;
        this.previous = null;
        this.page = this.capture(document);
      }
      this.refresh();
    });
  }

  resolve(document: Document): PageContext {
    const path = location.pathname;
    const primary = primaryColumn(document);
    const retained = (page: Background | null): page is Background =>
      !!page &&
      page.primary.isConnected &&
      page.primary === primary &&
      (page.content
        ? page.primary.contains(page.content)
        : page.primary.firstElementChild === null);
    const modal = hasModal(document);
    const changed = path !== this.path;
    if (changed) {
      this.cancelSettlement();
      this.previous = this.background ?? this.page;
      this.path = path;
      if (!modal && !modalRoute(path)) {
        this.background = null;
        // A same-turn DOM mount can still reveal that this was a modal route.
        this.settle(document);
      }
    }
    if (!retained(this.background)) {
      this.background = null;
    }
    if (!retained(this.previous)) {
      this.previous = null;
    }
    if (!retained(this.page)) {
      this.page = null;
    }

    const candidate = this.background ?? this.previous ?? this.page;
    if (
      candidate &&
      (modal || (modalRoute(path) && path !== candidate.pathname))
    ) {
      this.background = candidate;
    }
    if (modal) {
      this.cancelSettlement();
    }
    // Closing can remove the dialog several frames before history restores the
    // page URL. Retain the rendered background until that navigation arrives
    // or a standalone page replaces it; a timer cannot tell those apart.
    if (!modal && this.background?.pathname === path) {
      this.background = null;
      this.previous = null;
    }
    if (!this.background) {
      this.page = this.capture(document);
    }
    this.current = {
      pathname: this.background?.pathname ?? path,
      modalOpen: modal || this.background !== null,
    };
    return this.current;
  }

  dispose(): void {
    this.cancelSettlement();
    this.page = this.previous = this.background = null;
  }
}
