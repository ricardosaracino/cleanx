import type { Settings } from '../shared/settings.ts';
import { mark, type Targets } from './effects.ts';
import { queryAll, selectors } from './selectors.ts';

// The path signature covers older X builds (Minimal Twitter's MIT adapter).
export const grokIcons =
  'svg[data-icon="icon-logo-grok"], svg[data-icon="icon-grok"], svg:has(path[d^="M12.745 20.54"])';

const summaryIdentity = `${grokIcons}, [data-testid="GrokAction"], [data-testid="GrokPostSummary"], [data-testid="GrokProfileSummary"], [data-testid="ProfileSummary"], [aria-label="Grok actions" i], [aria-label="Grok" i], [aria-label="Ask Grok" i], [aria-label="Summarize with Grok" i], [aria-label="Explain this post" i], [aria-label="Summarize profile" i], [aria-label="Profile summary" i]`;
const protectedSurfaces =
  'header[role="banner"], [data-rail-overflow], nav[role="navigation"], [data-slot="xds-dock"], [data-slot="xds-dock-window"], [data-testid="GrokDrawer"], [data-slot="xds-dock-content"], [data-slot="xds-dock-body"], [role="log"], form, [contenteditable="true"]';

export function grokSummaryTargets(
  document: Document,
  settings: Settings,
  targets: Targets,
): void {
  if (
    !settings.hideGrokSummaries ||
    /^\/i\/grok(?:\/|$)/.test(location.pathname)
  ) {
    return;
  }
  for (const identity of queryAll(document, summaryIdentity)) {
    const control = identity.closest(
      'button, [role="button"], [role="menuitem"]',
    );
    if (
      !control ||
      control.closest(protectedSurfaces) ||
      !control.closest(
        `${selectors.primary}, ${selectors.sidebar}, ${selectors.hoverCards}, [role="menu"]`,
      )
    ) {
      continue;
    }
    mark(targets, control.closest('[role="menuitem"]') ?? control);
  }
}
