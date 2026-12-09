import type { Settings } from '../shared/settings.ts';
import { pageShell, selectors } from './selectors.ts';

declare const __CLEANX_FONT_CSS__: string;

const pageTarget = (selector: string) =>
  `:is(${selector}):not(:where(dialog,dialog *,[role="dialog"],[role="menu"],[role="dialog"] *,[role="menu"] *))`;

export function createStyles(settings: Settings, fontURL: string): string {
  const rules = ['[data-cleanx-hidden]{display:none!important}'];
  const minimal = ':where(html[data-cleanx-route~="minimal"])';
  const content = ':where(html[data-cleanx-route~="content"])';
  const profile = ':where(html[data-cleanx-route~="profile"])';
  const home = ':where(html[data-cleanx-route~="home"])';
  const searchPage = ':where(html[data-cleanx-route~="search"])';
  const primary = pageTarget(`[data-cleanx-primary],${selectors.primary}`);
  const frame = pageTarget(`[data-cleanx-frame],${pageShell.frame}`);
  const columns = pageTarget(`[data-cleanx-columns],${pageShell.columns}`);
  const layout = pageTarget(`[data-cleanx-layout],${pageShell.layout}`);
  const classicMain = pageTarget(pageShell.classicMain);
  const classicWrappers = pageTarget(
    `[data-cleanx-classic-wrapper],${pageShell.classicWrappers}`,
  );
  const sidebar = pageTarget(`[data-cleanx-sidebar],${selectors.sidebar}`);
  const search = `:is([data-cleanx-float-search],${selectors.sidebarSearch})`;
  const trends = `:is([data-cleanx-float-trends],${selectors.trends})`;
  if (settings.hideSuggestions) {
    rules.push(
      '[data-cleanx-collapsed-suggestion]{height:1px!important;min-height:1px!important;max-height:1px!important;overflow:hidden!important;visibility:hidden!important;padding-block:0!important;margin-block:0!important}',
    );
  }
  if (settings.hidePromoted) {
    rules.push(
      '[data-cleanx-collapsed-ad],html[data-app-version] main li[data-index]:has(article div > a:not([href*="/status/"]) + button[data-slot="xds-menu-trigger"]){height:1px!important;min-height:1px!important;max-height:1px!important;overflow:hidden!important;visibility:hidden!important;padding-block:0!important;margin-block:0!important}',
    );
  }
  if (settings.timelineWidth !== null) {
    rules.push(
      `@media(min-width:988px){${content} ${pageTarget(`[data-cleanx-width-frame],${pageShell.frame}`)}{--x-main-column-width:min(${settings.timelineWidth}px,var(--cleanx-available-width,${settings.timelineWidth}px))!important;max-width:none!important;width:100%!important}${content} :is([data-cleanx-width-root],[data-cleanx-width-layout]){min-width:0!important}${content} ${primary}{box-sizing:border-box!important;--x-timeline-max-width:100%!important;width:min(${settings.timelineWidth}px,var(--cleanx-available-width,${settings.timelineWidth}px))!important;max-width:min(${settings.timelineWidth}px,var(--cleanx-available-width,${settings.timelineWidth}px))!important;min-width:0!important;flex-shrink:1!important}}`,
    );
  }
  if (settings.minimalLayout) {
    rules.push(`
    ${minimal} ${sidebar}{visibility:hidden!important;width:0!important;max-width:0!important;min-width:0!important;flex:0 0 0px!important;margin:0!important;padding:0!important}
    ${minimal} ${sidebar} *{visibility:hidden!important}
    ${searchPage} ${sidebar}{display:none!important}
    @media(width < 1100px){${minimal} ${sidebar}{display:none!important}}
    @media(min-width:1100px){
      ${minimal} ${frame}{max-width:none!important;width:100%!important;padding-inline:0!important}
      ${minimal} ${columns}{grid-template-columns:minmax(0,1fr)!important;width:100%!important;max-width:none!important;min-width:0!important;padding-inline:0!important}
      ${minimal} ${layout}{grid-column:1 / -1!important;min-width:0!important;max-width:none!important;width:100%!important;margin-inline:0!important;padding-inline:0!important;flex:1 1 auto!important}
      ${minimal} ${layout}:not(main){display:block!important}
      ${minimal} ${classicMain}{align-items:center!important}
      ${minimal} ${layout} [data-cleanx-columns]{margin-inline:0!important}
      ${minimal} ${primary}{--x-timeline-max-width:100%!important;--cleanx-content-width:min(${settings.timelineWidth ?? 600}px,calc(100vw - var(--cleanx-nav-clearance,88px) - 16px));box-sizing:border-box!important;width:var(--cleanx-content-width)!important;max-width:var(--cleanx-content-width)!important;flex:0 0 auto!important;margin-inline-start:max(var(--cleanx-nav-clearance,88px),calc((100vw - var(--cleanx-content-width)) / 2))!important;margin-inline-end:0!important}
      ${minimal} :is(${layout},${frame},${columns},${primary}){overflow-x:clip!important}
      ${minimal} [data-cleanx-nav-fixed]{position:fixed!important;inset:0 auto auto 0!important;display:flex!important;align-items:flex-start!important;justify-content:flex-start!important;width:max-content!important;height:100dvh!important;max-height:100dvh!important;overflow:visible!important;z-index:20}
      ${minimal} [data-cleanx-compose]{--x-sidebar-expanded:0;position:fixed!important;inset:auto 16px 24px auto!important;width:max-content!important;min-width:52px!important;max-width:240px!important;margin:0!important;z-index:30}
      ${minimal} [data-cleanx-compose-space]{height:0!important;min-height:0!important;max-height:0!important;flex:0 0 0px!important;margin:0!important;padding:0!important;overflow:visible!important}
      ${minimal} ${sidebar} ${search}{position:fixed!important;top:12px!important;right:16px!important;width:220px!important;max-width:220px!important;z-index:10}
      ${minimal} ${sidebar} ${search},${minimal} ${sidebar} ${search} *{visibility:${settings.hideSearch ? 'hidden' : 'var(--cleanx-search-visibility,hidden)'}!important}
      ${home} ${sidebar} ${trends}{position:fixed!important;top:${settings.hideSearch ? '16' : '72'}px!important;right:16px!important;width:300px!important;max-height:75vh!important;overflow:auto!important}
      ${home} ${sidebar} ${trends},${home} ${sidebar} ${trends} *{visibility:${settings.trendsOnHome && !settings.hideTrends ? 'var(--cleanx-trends-visibility,hidden)' : 'hidden'}!important}
    }`);
  }
  if (settings.timelineWidth !== null || settings.minimalLayout) {
    rules.push(
      `@media(min-width:${settings.timelineWidth !== null ? 988 : 1100}px){${settings.timelineWidth !== null ? content : minimal} :is([data-cleanx-content-width],${classicWrappers}){box-sizing:border-box!important;--x-timeline-max-width:100%!important;width:100%!important;max-width:none!important;min-width:0!important}}`,
    );
  }
  if (settings.minimalLayout || settings.centerNavigation) {
    const navScope = settings.centerNavigation ? '' : `${minimal} `;
    rules.push(`@media(min-width:${settings.centerNavigation ? 688 : 1100}px){
      ${navScope}[data-cleanx-nav-stack]{box-sizing:border-box!important;display:flex!important;flex-direction:column!important;justify-content:${settings.centerNavigation ? 'safe center' : 'flex-start'}!important;row-gap:0!important;height:100dvh!important;min-height:0!important;max-height:100dvh!important;padding-block:8px!important;overflow:hidden!important}
      ${navScope}[data-cleanx-nav-stack]>*{flex:0 0 auto!important}
      ${navScope}[data-cleanx-nav-stack] [data-cleanx-nav-scroll]{flex:0 1 auto!important;height:auto!important;min-height:0!important;max-height:none!important;margin-block:0!important;padding-block:0!important;overflow-y:auto!important;overflow-x:hidden!important;justify-content:flex-start!important}
      ${navScope}[data-cleanx-nav-account]{flex:0 0 auto!important;margin-block:0!important;position:relative!important;inset:auto!important}
    }`);
  }
  if (settings.minimalLayout) {
    // Like Minimal Twitter's Sticky Header = on, leave native positioning and
    // Follow behavior alone. Only hide Search within the native profile toolbar.
    const toolbar = `:is(${primary} > :is([data-page-header],div.sticky),${primary} > div > :is([data-page-header],div:has([data-testid="TopNavBar"]))):not(:has(${selectors.modernProfile},[data-testid="profile-header"],[data-testid="UserProfileHeader_Items"]))`;
    const profileSearch = pageTarget(
      '[data-testid="SearchProfile"], [data-testid="ProfileSearchButton"], :is(button,[role="button"]):is([aria-label="Search" i],[aria-label="Search profile" i],:has(svg[data-icon="icon-search"]))',
    );
    rules.push(
      `@media(min-width:1100px){${profile} ${toolbar} ${profileSearch}{display:none!important}}`,
    );
  }
  if (settings.hideTimelineBorders) {
    rules.push(
      '[data-cleanx-primary]{border-left-color:transparent!important;border-right-color:transparent!important}',
    );
  }
  if (settings.hidePostBorders) {
    rules.push(
      '[data-cleanx-post]{border-bottom-color:transparent!important;border-top-color:transparent!important}[data-cleanx-post-separator]{border-color:transparent!important;background:transparent!important}',
    );
  }
  if (settings.navigationLabels === 'never') {
    rules.push(
      '[data-cleanx-nav-label]{display:none!important}[data-cleanx-nav-text-host]{font-size:0!important}[data-cleanx-nav-text-host] [data-cleanx-nav-symbol]{font-size:initial}[data-cleanx-nav-frame]{--x-sidebar-open:0!important;--x-sidebar-expanded:0!important}',
    );
  }
  if (settings.navigationLabels === 'always') {
    rules.push(
      '@media(min-width:1280px){[data-cleanx-nav-frame]{--x-sidebar-open:1!important;--x-sidebar-expanded:1!important}[data-cleanx-nav-label]{display:block!important;opacity:1!important;visibility:visible!important}}',
    );
  }
  if (settings.navigationLabels === 'hover') {
    const active = '[data-cleanx-nav-control]:is(:hover,:focus-visible)';
    const inactive = '[data-cleanx-nav-control]:not(:hover,:focus-visible)';
    const textHosts = `:is(${inactive}[data-cleanx-nav-text-host],${inactive} [data-cleanx-nav-text-host])`;
    // Text fill hides bare text without changing hit areas, icon colors, or
    // badge fonts. Element children retain their text unless marked as labels.
    rules.push(
      `@media(min-width:1280px){[data-cleanx-nav-frame]{--x-sidebar-open:0!important;--x-sidebar-expanded:0!important}[data-cleanx-nav-frame]:has(${active}){--x-sidebar-open:1!important;--x-sidebar-expanded:1!important}[data-cleanx-nav-label]{display:block!important;opacity:0!important;transition:opacity .15s}${active} [data-cleanx-nav-label]{opacity:1!important}${textHosts}{-webkit-text-fill-color:transparent!important}${textHosts}>:not([data-cleanx-nav-text-host]){-webkit-text-fill-color:currentColor!important}}@media(prefers-reduced-motion:reduce){[data-cleanx-nav-label]{transition:none!important}}`,
    );
  }
  if (settings.transparentSearch) {
    rules.push(
      '[data-cleanx-search],[data-cleanx-search] input,[data-cleanx-search]>div:first-child,[data-cleanx-search]>div:first-child>div,[data-cleanx-search] [data-slot="xds-combobox-input-group"]{background-color:transparent!important;border-color:transparent!important}',
    );
  }
  if (settings.hideSearch) {
    rules.push(
      `${sidebar} :is(${selectors.sidebarSearch}){display:none!important}`,
    );
  }
  if (settings.hideTrends) {
    rules.push(`${sidebar} ${trends}{display:none!important}`);
  }
  if (settings.openSans) {
    rules.push(__CLEANX_FONT_CSS__.replaceAll('./fonts/', fontURL));
    rules.push(
      'html body,html body :is(div,span,p,a,button,input,textarea,select,label):not(pre *,code *,kbd *,samp *){font-family:"Open Sans Variable",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important}',
    );
  }
  return rules.join('\n');
}
