# Validation record

**0.1.5** · December 12, 2026 · Windows · Node.js 24.13.0.

## Native profile visitor verification banner

The existing Verification banner control now targets the complete `verified_profile_visitor_upsell` container. Supplied markup exposed both an unrecognized personalized heading and an unlabeled close button outside the body; recognizing only the heading would leave the background and close button visible. Native-ID detection runs before header-dependent fallback matching, so translated copy and incomplete profile/banner hydration are supported. Older text-based banner detection remains available.

All four verification-banner cases passed in classic and modern fixtures, alongside 14 profile/settings regression cases. The supplied visitor structure is preserved with invented handles. Coverage checks the outer card, close button, CTA, and empty spacing; changed wording, absent headers/tabs/actions, insertion/replacement and test-ID changes; protected content and real sidebars; route changes; and native controls after restoration on disable/pause/reset. One initial classic test placed its sidebar sample in the timeline's recommendation aside; correcting the fixture selector and rerunning all four banner cases passed.

Formatting, ESLint, strict TypeScript, all ten unit tests, and the production build passed. The unpacked extension is rebuilt in `dist/`. These checks use the supplied markup in fixtures; a signed-in live-X session was not inspected.

```powershell
npm.cmd run check
npm.cmd run test:e2e -- tests/browser/verification-banner.spec.ts tests/browser/profile-controls.spec.ts tests/browser/profile.spec.ts --reporter=line --output=.cache/visitor-verification-tests
npx.cmd playwright test tests/browser/verification-banner.spec.ts --reporter=line --output=.cache/visitor-verification-rerun
```

## Affiliates profile control

Profile now includes an independent Affiliates switch directly below Followers and following. It starts off, hides the complete Affiliates link/count, and collapses only empty wrappers on profiles and recognized hover cards. Existing follower preferences continue to preserve Affiliates unless its own setting is enabled. Storage schema version 1 and permissions are unchanged.

All 28 focused Chromium cases passed. The supplied nested link markup is covered in classic and modern profiles, Photos, known hover cards, and generic profile previews. Checks cover independent controls, shared-row spacing, query strings/trailing slashes, localized labels, reused/replaced links, pause/reset restoration, and popup/options persistence and synchronization. Matching links in biographies, translations, website fields, posts, editing forms, and directory user rows remain visible; external and unrelated routes are excluded.

All ten unit tests, formatting, ESLint, strict TypeScript, and the production build passed. The rebuilt unpacked extension is in `dist/`. Validation uses controlled fixtures with the supplied markup; the signed-in live profile was not inspected.

```powershell
npm.cmd run check
npm.cmd run test:e2e -- tests/browser/profile-controls.spec.ts tests/browser/profile.spec.ts tests/browser/extension.spec.ts tests/browser/verification-banner.spec.ts --reporter=line --output=.cache/affiliates-profile-tests
```

## Premium navigation signup control

The existing Premium navigation setting now recognizes `/i/premium_sign_up` and `data-testid="premium-signup-tab"` independently. Existing Premium routes, neutral defaults, storage, and navigation/More-menu boundaries are preserved.

All 25 focused Chromium cases passed, including two new cases using the supplied icon-only link markup in classic and modern fixtures. They cover dynamic insertion and attribute updates, replacement More-menu items, restoration on disable/pause/reset, and native click handling after restoration. Matching links in posts, account menus, and external navigation destinations remain visible. All ten unit tests, formatting, ESLint, strict TypeScript, and the production build passed; `dist/` contains the rebuilt extension.

```powershell
npm.cmd run check
npm.cmd run test:e2e -- tests/browser/audit.spec.ts tests/browser/navigation-controls.spec.ts --reporter=line --output=.cache/premium-navigation-tests
```

Validation uses the supplied markup in controlled fixtures rather than a signed-in live-X session.

## Profile verification banner

The Profile section now includes an independent Verification banner switch below Default profile page. It starts off and hides the complete English “You aren’t verified yet” callout, its native actions, and dedicated empty spacing. Existing preferences and storage schema version 1 are preserved.

All 27 focused Chromium tests passed, including classic and modern banner cases and settings persistence/synchronization between options and popup. Coverage includes Photos and other profile content tabs, delayed actions, replaced cards, reused text nodes, modal backgrounds, restoration on switch-off/pause/reset, and working native actions after restoration. Matching content in biographies, posts, sidebars, forms, hover cards, dialogs, and after profile tabs stays visible. Existing profile and extension regressions also passed.

Formatting, ESLint, strict TypeScript, all nine unit tests, and the production build passed. The 500px settings view was visually reviewed, and the 320px view has no horizontal overflow. The unpacked extension is rebuilt in `dist/`.

```powershell
npm.cmd run check
npm.cmd run test:e2e -- tests/browser/verification-banner.spec.ts tests/browser/profile-controls.spec.ts tests/browser/profile.spec.ts tests/browser/extension.spec.ts --reporter=line --output=.cache/verification-banner-tests
```

The supplied screenshot establishes the visible banner copy; its signed-in DOM was not available. After reloading the extension and refreshing X, enable Profile → Verification banner and confirm the reported card and its spacing disappear. Authenticated live-X behavior is not claimed as verified.

## Compatibility audit against Minimal Twitter 6.6.0

Classic and modern Chromium fixtures exercise the following regressions.

- A newly inserted virtualized ad measures 1px before the mutation observer runs. Post text and quoted content with the same link/menu arrangement keep their native height. A recycled row's menu responds to clicks.
- Hiding Lists or Profile preserves post and account menu actions. The tests cover inline and portaled More menus, changes in menu ownership, the modern rail's sibling logo, and restoration on pause.
- Recommendation cards keep unrelated Edit profile and Help buttons usable. Coverage includes split list items, topic carousels identified by accessible name or local URL, and dedicated recommendation sections on Notifications and Bookmarks.
- A localized trends card hides or floats according to the Home settings. A neighboring news card and a foreign trend link stay visible with Hide trends alone.
- Engagement counts, unread badges, and promoted rows update when X changes only their native attributes. Removing the attributes restores the original presentation.

All 121 Chromium tests passed, including 12 new regression cases and four runs with the unpacked reference extension across both layouts and extension load orders. Formatting, ESLint, strict TypeScript, all nine unit tests, and the production build passed. The reported signed-in profile card still lacks a DOM capture.

```powershell
npm.cmd run check
npm.cmd run build
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=line --output=.cache/compat-audit-full
```

## December 9 profile follow suggestions

The existing Follow suggestions switch now recognizes nested native/ARIA headings, `div` cards with account evidence, the “Follower suggestions” label, adjacent suggestion rows with their connect-people footer, and accessible-list account carousels. The comparison used Minimal Twitter 6.6.0 at `f6c4c8282d722a6d4f2f92d41d3b80157563177a`; its carousel selector covered a structure missed by the old matcher. Plain cards disappear completely, and dedicated virtualized rows retain a 1px height with no vertical padding or margins. Settings, version, permissions, and storage schema remain unchanged.

All eight new classic/modern Chromium cases passed. Coverage includes Minimal layout on/off, delayed text and card insertion, replacement, recycled post rows and footer links, row-attribute changes, Home/profile-tab navigation, retained profile context behind a composer, and complete restoration on switch-off, pause, and reset. A restored native Follow button still responds to clicks. Negative cases cover follower directories, people search, Lists and media carousels, mixed-content modules, external profile links, posts, biographies, hover cards, popovers, tooltips, forms, editors, menus, and dialogs.

All 28 existing extension/profile/compatibility cases passed, including four actual Minimal Twitter coexistence cases across both layouts and load orders. Those cases now check the additional profile recommendation card and its restoration while the reference extension's styles remain intact. Formatting, ESLint, strict TypeScript, all nine unit tests, and the production build passed. The unpacked extension was rebuilt in `dist/`; no store release or ZIP was generated for this change.

Commands:

```powershell
npm.cmd run build
npm.cmd run check
npx.cmd playwright test tests/browser/suggestions.spec.ts --reporter=line --output=.cache/suggestions-tests
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test tests/browser/extension.spec.ts tests/browser/profile.spec.ts tests/browser/profile-controls.spec.ts tests/browser/compatibility.spec.ts --reporter=line --output=.cache/suggestions-regressions
```

The user's intermittent signed-in recommendation card was not captured or reproduced live. These results establish the fixture-backed matching fixes, not the exact DOM of that rollout. With Follow suggestions already enabled, confirm the reported card stays hidden on a signed-in profile after navigation and scrolling; turning the switch off should restore its native controls.

## Default profile page

The Profile section now has Default / Posts All / Photos segments using the same markup and visual styles as Navigation labels. Posts All targets `/username/all`; Photos targets `/username/media?filter=photo`. Defaults remain neutral. The preference applies on the next main-profile entry and preserves explicit tab links, manual choices, and Back/Forward. `/username/all` is recognized by the existing profile and layout controls.

All 22 new Chromium fixture cases passed, along with 34 existing settings, navigation, profile, and modal cases. The new cases verify native click and pointer-driven menus, delayed hydration, URL and rendered-view changes, document identity, and document-request counts. Synchronous and asynchronous full-page fallbacks are blocked, including callbacks arriving after timeout or pause. Missing choices, unrelated menus, user input, pause, reset, and modals leave the current view usable. Settings persistence, reset, synchronization, keyboard navigation, and the 320px layout passed; screenshots of both segmented groups were visually compared.

Formatting, ESLint, strict TypeScript, and all nine unit tests passed. Version 0.1.5, permissions, and storage schema version 1 are retained. The former Timeline Photos switch is not restored.

Commands:

```powershell
npm.cmd run check
npm.cmd run test:e2e -- profile-default.spec.ts
npm.cmd run test:e2e -- extension.spec.ts navigation-controls.spec.ts profile.spec.ts modals.spec.ts
```

Signed-in X verification is still pending. The public request for the supplied `/momokashinryu14/all` profile redirected to login; fixture results do not establish the DOM or event handling of an authenticated rollout. On a signed-in profile, confirm both destinations, no additional document load, and manual Media-menu operation from Videos and Photos.

## 0.1.5 version and package verification

The patch increment updates release metadata and current release references. Dependency versions, extension permissions, and storage schema version 1 remain unchanged.

`npm.cmd run package` passed formatting, ESLint, strict TypeScript, all eight unit tests, and production manifest, resource, icon, and ZIP validation. The extension was rebuilt in `dist/`, and `release/cleanx-0.1.5.zip` and its SHA-256 checksum were generated.

A separate artifact check confirmed that the source manifest, package metadata, both root lockfile versions, built manifest, and ZIP manifest all report 0.1.5. The built and packaged manifests match the source manifest, and the ZIP checksum matches its recorded value. Browser verification below retains its original versions and results.

## 0.1.4 native profile headers

Version: **0.1.4** · Checked December 8, 2026 · Windows · Node.js 24.13.0.

The custom profile-header controller and Message/notification shortcuts have been removed. Like Minimal Twitter with Sticky Header enabled, CleanX leaves X's native positioning and Follow control alone. Profile Search remains hidden through scoped CSS on desktop Minimal profile pages.

All 20 focused profile/modal cases and all 64 browser cases passed, including all four Minimal Twitter 6.6.0 coexistence cases. Formatting, ESLint, strict TypeScript, and all eight unit tests passed. The production extension was rebuilt in `dist/`; version, settings, permissions, and storage schema are unchanged.

The classic fixture now gives the native outer header wrapper sticky positioning; the previous short static wrapper only worked with CleanX's forced positioning. Native-header tests establish the sticky baseline before enabling Minimal layout. The intentional overflow trap is exercised separately. Tests cover unchanged native controls, no generated shortcuts, original Message/notification handlers, profile Search scope, replacement headers, resizing, pause, and modal header geometry.

Commands:

```powershell
npm.cmd run check
npx.cmd playwright test tests/browser/profile.spec.ts tests/browser/profile-controls.spec.ts tests/browser/modals.spec.ts --reporter=line --output=.cache/native-header-focused
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npm.cmd run test:e2e -- --reporter=line --output=.cache/native-header-full
```

Authenticated verification of the reported signed-in profile remains pending.

## Previous build: stable background layout behind modals

All 68 Chromium browser cases passed in the full run, including all four Minimal Twitter 6.6.0 coexistence cases. The eight new modal cases passed independently before the full run. Formatting, ESLint, strict TypeScript, and all eight unit tests passed. The production extension was rebuilt in `dist/`; version, preferences, permissions, and storage schema remain unchanged.

- **Reproduction and correction:** With an 800px Minimal timeline, changing `/home` to `/compose/post` while opening a modal exposed a 320px sidebar and reduced the timeline to 600px in both original fixtures. Shared background-page context now keeps the sidebar hidden and preserves timeline position/width, navigation placement, floating search/trends, and profile styling across modal URL changes. Closing waits for URL restoration or actual page replacement, avoiding the search/trends flash caught during the focused tests.
- **Modal lifecycle:** Both classic and modern fixtures cover Home and profiles, the real Post control, native dialogs, classic and modern modal surfaces, Reply, nested flow dialogs, browser Back/Forward, URL-before-DOM and DOM-before-URL opening/closing, and sidebar replacement. Frame sampling verifies stable background geometry and visibility. Dialog inputs and sidebar-like modal content retain their native sizing and visibility.
- **Preferences and boundaries:** Tests cover 600/800/1000px selections at 1920/1100/1099/988px viewports, search/trends settings, pause/resume, disabling Minimal layout, and reset/re-enable while a modal is open. Direct Search, chat, settings, and standalone compose routes retain their existing behavior. Nonmodal portals, menus, and tooltips do not freeze routing; replacing background content releases its saved context.
- **Coexistence:** All four real Minimal Twitter cases now also open and close a composer modal and verify the retained profile layout in both extension load orders.

Commands:

```powershell
npm.cmd run build
npx.cmd playwright test tests/browser/modals.spec.ts --reporter=line --output=.cache/modal-results
npm.cmd run check
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npm.cmd run test:e2e -- --reporter=line --output=.cache/modal-full-results
```

These checks use controlled fixtures with the real extensions. An authenticated live-X session was not available; verify Post/Reply opening and closing in the signed-in account after reloading the extension and refreshing X.

## Previous build: profile controls and header shortcuts

**Superseded:** The shortcut controller and its header-action/menu tests have been removed. The following results describe that previous implementation; they do not establish that the reported signed-in button issue was resolved. Profile-field coverage remains in the current suite.

All 60 Chromium browser cases passed in the full run, including all four Minimal Twitter 6.6.0 coexistence cases. The seven added cases cover profile fields, header actions, notification menus, and category settings. After a final guard preserving ordinary website links labeled "Show translation", both classic and modern profile/card regressions passed again. Formatting, ESLint, strict TypeScript, and all eight unit tests passed. The production extension was rebuilt in `dist/`; version, permissions, and storage schema remain unchanged.

- **Profile fields:** Bio hides its associated translation switch and recognized translated text. Professional category defaults off and persists and synchronizes between popup and options. Each Profile toggle is tested independently and together on full profiles, explicit hover cards, generic popovers, and replacement tooltip cards, including modern field icons and avatar markup and query-string/trailing-slash links. Pause/reset restore fields and spacing; Follow/Following actions, join dates, editing forms, post lookalikes, external links, and unrelated popovers remain available.
- **Header actions:** Message and notification shortcuts mirror native availability, visibility, accessible names, icons, disabled state, and notification state. Tests exercise keyboard activation, original controls, source/header replacement, delayed profile switches, profile tabs, existing native header actions, missing controls, narrow viewports, settings changes, route cleanup, and zero idle shortcut writes.
- **Menus and layout:** A native notification menu anchored to an off-screen source stays usable beside the header shortcut while retaining its transform and handlers. Resize and pause cleanup are covered. A visual check of the modern fixture at the default 600px column confirmed both 34px shortcuts fit without header overflow.

Commands:

```powershell
npm.cmd run build
npm.cmd run check
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=line --output=.cache/profile-controls-full-results
npx.cmd playwright test tests/browser/profile-controls.spec.ts --grep 'every profile toggle' --reporter=line --output=.cache/profile-controls-final-results
```

These checks use controlled fixtures and installed extensions. A signed-in live-X session was not available; real account Message and notification behavior still needs live verification.

## Previous build: audit cleanup and Minimal Twitter compatibility

All 53 Chromium browser cases passed in one full run, including all four Minimal Twitter 6.6.0 coexistence cases. Formatting, ESLint, strict TypeScript with unused-local/parameter checks, and all eight unit tests passed. Version, preferences, permissions, and storage schema remain unchanged.

- **Cleanup:** Removed three unused icons, obsolete UI selector fragments and helper arguments, unused settings section metadata, four marker names/writes, unnecessary exports, and `Effects.apply`'s unused return bookkeeping. All 18 source modules, dependencies, font subsets, icons, and license assets remain in use. Existing neutral-default, storage, accessibility, and restoration checks passed after cleanup.
- **Counts:** Modern view actions identified by labels, bar-chart icons, and SVG `use` references hide correctly. Analytics wrapper removal preserves neighboring actions. Like/Repost settings independently cover post-detail totals, including quotes, query strings, and trailing slashes. Native action buttons and unrelated links in post text, biographies, dialogs, menus, other origins, and outside the primary column remain available.
- **Home tabs and post borders:** Classic and modern Home rows hide Manage timelines while preserving surrounding header controls and embedded tabs. Profile navigation restores its tabs. Virtualized post wrappers lose border colors without changing dimensions, backgrounds, embedded cards, or unrelated rows.
- **Badges and search:** The recognized account's brand-colored notification dot hides without affecting unrelated menu triggers. Nested sidebar search input groups become transparent without changing dimensions or dialog inputs. Native account-menu clicks, independent switches, dynamic replacements, and pause restoration are covered.
- **Earlier fixes:** The full run retained coverage for nested clipping wrappers, resizing across 1100px and 988px, loading before primaryColumn exists, sticky profile headers and native vertical scrollers, the 500px popup, and the 1000px timeline limit.
- **Attribution:** The README prominently credits and links to Minimal Twitter. The bundled MIT notice remains present; compatibility notes record the upstream commit and the six corrected variants.

Commands:

```powershell
npm.cmd run build
npm.cmd run check
npx.cmd playwright test tests/browser/audit.spec.ts --reporter=list --output=.cache/audit-focused-results
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=list --output=.cache/audit-full-results
npm.cmd run package
```

The user reported that the preceding layout correction is working. The new compatibility fixes were verified with controlled fixtures and real extensions, informed by upstream source and cached public X markup; an authenticated live-X session was not used for this audit.

## Previous build: nested wrappers, resizing, and loading before primaryColumn

All 47 Chromium browser cases are verified, including four Minimal Twitter 6.6.0 coexistence cases. The full run passed 45 cases; two new loader cases reached the final pause-restoration assertion and expected `flex-start`, which this Chromium serializes as `flow-start`. After accepting either native serialization, both cases passed on rerun. Formatting, ESLint, strict TypeScript, and all eight unit tests passed.

- **Reported clipping:** The classic fixture now includes the two intermediate wrappers from the supplied DOM report. Tests exercise native 990px and 1050px ancestor widths, rather than only a max-width on the immediate columns row. The primary column's painted right edge stays reachable, its ancestors contain its full width, and the document does not overflow horizontally.
- **Resizing:** Both DOM variants exercise Default, 600, 950, and 1000px selections while resizing down and back up through 1920, 1357, 1100, 1099, 1089, 1024, 988, and 987px. The native fixture exposes its sidebar from 988px, including the interval the former fixture incorrectly hid. Minimal layout keeps it hidden; replacement sidebars are hidden immediately, and excluded routes, disabling Minimal layout, and pause restore native visibility.
- **Early profile loading:** Direct and nested page indicators work on cold loads with no primaryColumn, replacement wrapper trees, empty retained wrappers, and subsequent column/header/feed insertion. The indicator stays centered within the current page or column, remains 32px square, and continues animating. Stylesheet identity stays stable, detached wrappers lose their markers, and component loaders outside the primary column do not expand unrelated paths.
- **Existing behavior:** Profile pinning and real vertical scrollers, floating desktop search and Home trends, route/history changes, native sidebar width reservations, cleanup, and idle DOM writes remain covered. The 500px popup, 1000px limit, removed controls, and saved preferences are unchanged.

Commands:

```powershell
npm.cmd run build
npm.cmd run check
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=list --output=.cache/layout-fix-results
npx.cmd playwright test tests/browser/loading.spec.ts --grep 'before primaryColumn exists' --reporter=list --output=.cache/layout-loader-results
npm.cmd run package
```

These are controlled fixture checks using the real extensions. The provided signed-in DOM report informed the fixture; the corrected build still needs verification in that authenticated X tab. Earlier records below describe previous builds and test assumptions.

## Previous build: control removal, sizing, and loading transitions

All 43 Chromium browser cases are verified, including all four Minimal Twitter 6.6.0 coexistence cases. The full run passed 41 cases; two layout assertions still expected the previous 800px selection after the test selected 1000px. After correcting those expectations to 998px of inner content, both affected cases passed on rerun. Formatting, ESLint, strict TypeScript, all eight unit tests, and production package validation passed.

- **Removed controls:** Unstick and Birthdate are absent from settings and content handlers. Saved values for those retired controls neither affect X nor count as customizations; Reset removes them while preserving unrelated storage. Birthdates remain visible on full profiles and hover cards.
- **Sticky headers:** Minimal layout keeps its existing profile pinning. A native toolbar with plain `div`/`span` title text also remains pinned after scrolling 900px, even with the retired Unstick preference saved. Back, Follow/Following, header-only wrappers, hidden responsive headers, real vertical scrollers, and pause/resize restoration are covered.
- **Expanded width:** Every 50px increment from 600 through 1000 saves through the slider. Reload and popup synchronization preserve 1000; Default restores the native setting. Content route coverage exercises 600, 800, and 1000px, native sidebar constraints, narrow viewports, label expansion, and growth after resizing.
- **Clipping regression:** Both DOM variants reproduce a native 1050px cap on the column row. Before the fix, the right edge failed hit testing despite the requested content width. The corrected row paints the full profile and notification content at 600, 800, and 1000px in 1832px and 1920px viewports. Pause restores the native cap.
- **Loading regression:** Before the fix, the first painted loader was 99px off center in an 800px column. Loader-only, header, and feed insertion frames now retain the same center, 32px indicator dimensions, and running animation object. Feature stylesheet identity is stable. Loaders in posts, buttons, cards, media, and dialogs retain their own sizing. Existing transition tests also cover replacement sidebar visibility, route exceptions, history, cleanup, and idle DOM writes.
- **Popup and screenshots:** The popup measures 500×590 with no horizontal overflow; the options page still fits 320px and passes its accessibility audit. Five 1280×800 store screenshots and the 500×590 popup preview were regenerated. The popup and profile screenshot were visually reviewed. `dist` and `release/cleanx-0.1.4.zip` contain the current build.

Commands:

```powershell
npm.cmd run build
npm.cmd run check
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=list --output=.cache/sizing-full-results
npx.cmd playwright test tests/browser/layout.spec.ts --grep 'width expands' --reporter=list --output=.cache/sizing-layout-results
npm.cmd run screenshots
node scripts/package.mjs
```

These are fixture-based checks using the real extensions, not an authenticated live-X session. The records below describe earlier builds and their former controls and dimensions; use this section for the current build.

## 0.1.4 profile and settings verification

All 32 Chromium browser tests passed, including all four actual Minimal Twitter 6.6.0 coexistence tests. The six new browser cases cover both classic and redesigned profile structures. Formatting, ESLint, strict TypeScript, all six unit tests, and production package validation passed. Five release screenshots and the popup preview were regenerated for 0.1.4.

| Area                        | Coverage                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pinned profile header       | Back, display name, and native Follow controls remain in the viewport after scrolling 900px, with the header aligned to the 800px content column. Follow clicks update the original button to Following; Requested state is preserved. Back navigation works. Classic header-only wrappers and hidden modern responsive headers are covered.                                |
| Profile layout boundaries   | Profile search hides only under desktop Minimal layout; the sidebar search remains available. Pinning overrides Unstick on profiles. Minimal off, 800px resizing, Home, follower-directory routes, SPA header replacement, pause, and restoration are covered.                                                                                                              |
| Complete connection hiding  | Whole follower/following links disappear, including nested wrappers and trailing-slash URLs. Empty connection containers measure zero height. Mutual-follow avatars, text, padding, margins, and wrappers disappear, reducing the fixture's profile height by more than 60px. Query-string variants, shared rows, independent toggles, and dynamic hover cards are covered. |
| Profile isolation           | Affiliates, join dates, links in biographies and posts, lookalike profile content inside posts, and editing forms remain visible. Re-rendered links are hidden and pausing restores them.                                                                                                                                                                                   |
| Grok summaries              | Profile, post, legacy-icon, and portal menu actions hide with the new switch. Native navigation, floating launchers, open conversation controls, ordinary text/links, and the standalone Grok app remain governed by their existing behavior. SPA replacement and independent summary/drawer toggles are covered.                                                           |
| Settings and storage        | View, Reply, Repost, and Like counts appear in order as visible rows; the accordion and aggregate switch are absent. Followers and following is under Profile. Independent choices persist after reload and sync with the popup. Existing saved follower/reply choices load unchanged; the new summary preference defaults to off.                                          |
| Accessibility and layout    | The settings axe audit reports no WCAG A/AA violations. Options fit a 320px viewport, the popup retains its 420×590 dimensions, and full options render at 1280×800. The popup is deliberately fixed at 420px; narrow-layout coverage uses the resizable options page.                                                                                                      |
| Minimal Twitter coexistence | Both DOM variants and both extension load orders cover pinned headers and native Follow actions, hidden profile search and summaries, complete connection hiding, preservation of Affiliates, and restoration of CleanX-owned changes on pause.                                                                                                                             |

Commands:

```powershell
npm.cmd run build
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=list --output=.cache/v014-browser-results
npm.cmd run package
npm.cmd run screenshots
```

These are controlled fixtures with the real installed extensions. The cached public markup informed the adapter, but authenticated live-X behavior, including the current account's native Follow-header rollout, is not claimed as verified.

## 0.1.3 navigation, dock, and content-width verification

All 26 Chromium browser tests passed, including the four tests with the actual Minimal Twitter 6.6.0 extension in both load orders. After the final dock adjustment, the four affected Grok and Post-positioning tests passed again. Formatting, ESLint, strict TypeScript, all six unit tests, and production package validation passed. Release screenshots were regenerated for 0.1.3.

| Area                        | Coverage                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Icons mode                  | Classic and redesigned rails with Chat as a button, More outside `nav`, a profile link, and an account avatar plus name, handle, and trailing menu icon. Only the primary icons/avatar remain; native account and More menus retain text and work by click.                                                                                                                       |
| Labels and accessible names | Default restores original markup, Labels reveals text, Hover responds to keyboard focus across navigation and account. Controls retain accessible names; text rerenders update generated names, and later names supplied by X survive pause.                                                                                                                                      |
| Floating Grok               | Nested launchers, missing closed-state attributes, legacy drawers, standalone dock buttons, a small fixed portal control, and SPA replacement. Separate Grok launchers hide even with an open Chat conversation in the same dock. Explicitly opened Grok conversations and profile/post actions remain usable; closing hides the launcher again. Toggling off restores launchers. |
| Post clearance              | Native Post stays at the bottom right and clears visible collapsed dock controls, including a standalone Chat launcher.                                                                                                                                                                                                                                                           |
| Content pages               | Home, profile and media/replies tabs, notifications and mentions, Explore, bookmarks, lists, communities, post details, and search at 600px and 800px, with Minimal layout on and off. Headers, tabs, feeds, and content rows expand to the column's 598px/798px inner width.                                                                                                     |
| Resizing and isolation      | Native sidebars retain room at 1280px; 1040px and 800px layouts avoid horizontal overflow. Direct resizing back to 1920px restores the requested 800px column. Profile avatars, embedded media, cards, and unrelated dialogs retain their sizes. Chat, standalone Grok, settings, and compose routes retain native width. Pause/reset remove owned changes.                       |
| Minimal Twitter coexistence | Both classic and redesigned fixtures, both extension load orders, Icons labels and account text, wide notification content, native Post placement, and pause preserving the reference extension's styles.                                                                                                                                                                         |

The added cases reproduced the missing button/account labels, nested and stateless Grok launchers, and inner content caps before the fixes. Resize coverage also caught and corrected a classic-layout column that stayed narrow after the window grew. The final dock test uses fixed conversation windows so its close action is tested outside the navigation rail.

Commands:

```powershell
npm.cmd run build
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test --reporter=list
npx.cmd playwright test tests/browser/rollouts.spec.ts tests/browser/layout.spec.ts --grep 'Grok|floats the native' --reporter=list --output=.cache/dock-regression-results
npm.cmd run package
npm.cmd run screenshots
```

These tests use invented content and controlled DOM variants with the real installed extensions. They do not verify the exact markup of the user's signed-in X rollout. The authenticated checks below remain necessary before store submission.

## 0.1.2 typography verification

The extension UI uses a shared 1.25 font scale across all 36 explicit font-size declarations, including responsive rules and the privacy page. Computed browser measurements confirmed popup labels increased from 12px to 15px, wide settings labels from 13px to 16.25px, descriptions from 10px to 12.5px, and privacy paragraphs from 13px to 16.25px. Open Sans and the existing control sizes are retained; switch width still measures 34px.

The existing settings UI browser test passed, covering accessibility, saved preferences, and cross-page updates. Browser measurements and visual review covered the 420×590 popup, 1280×800 full settings, and 320px-wide settings and privacy pages. No horizontal scrolling, clipped labels, or overlapping navigation text was found. Rows wrap naturally to accommodate the larger text.

The package checks cover formatting, lint, strict types, the six existing unit tests, production manifest/resources, and ZIP validation. Refreshed screenshots show version 0.1.2. X content scripts, permissions, and the preference schema have no changes in this patch; the behavior checks below are the retained 0.1.1 baseline.

Patch commands:

```powershell
npx.cmd playwright test tests/browser/extension.spec.ts --grep 'settings UI' --reporter=list
npm.cmd run package
npm.cmd run screenshots
```

## 0.1.1 behavior baseline

| Check                                          | Result                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript strict type checking                | Passed                                                                                                                                                                                                                                                  |
| Node unit tests                                | 6 passed                                                                                                                                                                                                                                                |
| Chromium browser tests                         | 21 passed, including all four optional coexistence tests                                                                                                                                                                                                |
| WCAG A/AA automated audit of the settings UI   | No violations reported by axe                                                                                                                                                                                                                           |
| Popup layout and cross-page preference updates | Passed at 420×590                                                                                                                                                                                                                                       |
| Classic and redesigned X fixtures              | Profile, navigation, timeline, interface, pause/reset, dynamic hover, and routing checks passed                                                                                                                                                         |
| Actual Minimal Twitter 6.6.0 extension         | Both DOM fixtures in both load orders; account placement, 800px content width, and native Post positioning passed; CleanX pause preserved the reference extension's styles                                                                              |
| Account and navigation layout                  | Combined group centers without excess scrolling at 1920×916; at 1280×420 only navigation scrolls, with the account and last navigation item reachable by keyboard                                                                                       |
| Timeline width and clearance                   | 600px and 800px outer columns measured with 598px and 798px inner content; centered in the 1920px viewport; navigation clearance and no horizontal overflow at 1280×720 across label modes, including hover expansion; native layout returns at 800×900 |
| Native controls and Grok                       | Original account and Post click handlers still work; Post is 16px from the right and 24px from the bottom, rising above a visible launcher; closed Grok variants hide while open conversations and profile/post actions remain available                |
| Ordinary videos and virtualized ads            | Video tracking wrappers remain visible; recognized ad rows collapse without a zero-height fallback                                                                                                                                                      |
| Profile editing isolation                      | Editing dialogs and lookalike post content remain untouched                                                                                                                                                                                             |
| Fonts                                          | Packaged Open Sans loads from extension resources and is reversible on X                                                                                                                                                                                |
| ZIP and manifest                               | 34 packaged files; manifest references, PNG dimensions, production permissions, and ZIP contents validated                                                                                                                                              |
| Store images                                   | Three 1280×800 screenshots, 128px icon, and popup preview generated and visually reviewed                                                                                                                                                               |

Commands used:

```powershell
npm.cmd run package
$env:CLEANX_REFERENCE_PATH = '.cache/minimal-twitter'
npx.cmd playwright test
npm.cmd run screenshots
```

The five new layout regression tests use a separate account branch, native flex spacers, a nested 600px content cap, and collapsed dock variants. Before the fix, the redesigned fixture reproduced an account gap of 410px, a timeline center displaced by 120px, and an unhidden label-based Grok launcher. Classic and redesigned layout screenshots were also reviewed at 1920×916 with Open Sans enabled. These fixtures contain invented content and are not screenshots of a signed-in X session.

## Public profile markup check

Public X profile HTML was fetched directly from `https://x.com/OpenAI` and `https://x.com/jack` on the validation date. The redesigned profile structure informed the adapter. The fetched OpenAI HTML was then served through a browser test route at its X origin with CleanX installed. Bio and website hiding, preservation of the join date, and restoration on pause passed against this actual markup. No private profile or account data was used, and the downloaded pages are excluded from the repository and package.

This was a check of fetched public markup, not an authenticated live-X session. A direct Chromium navigation to X failed with `ERR_HTTP_RESPONSE_CODE_FAILURE` in this environment.

## Remaining checks before Chrome Web Store submission

In a signed-in desktop Chrome session, load `dist` and refresh X:

1. Confirm Calls and Creator Studio hide and restore in the actual account's sidebar and overflow menu.
2. Check all five profile fields on your profile, another user's profile, and their hover previews. Check an absent-field profile and an editing dialog.
3. Scroll a real timeline with ordinary videos and promoted posts. Look for blank spaces, overlapping rows, and incorrect filtering.
4. Enable Minimal layout and confirm the account sits directly below navigation without unnecessary scrolling. Enable Center vertically, shorten the window, and open both the account menu and floating Post composer. Confirm Post sits at the bottom right and clears a visible dock launcher.
5. Set Navigation labels to Icons and confirm Chat, More, Profile, and account text disappear, leaving their icons/avatar. Open More and the account menu; check their menu text and actions. Check Labels, Hover with keyboard focus, and Default restoration.
6. Change timeline width from 600px to 1000px on Home, profiles and their tabs, notifications, Explore, bookmarks, lists, communities, post details, and search. Confirm headers, tabs, loaders, and content expand with normal media proportions and the full right edge remains visible. Resize narrower and wider, checking sidebar space and horizontal scrolling. Check trends, Following, and all three X themes; Chat, standalone Grok, settings, and compose should retain native layout.
7. Turn on Hide floating Grok button and confirm the launcher disappears, including after navigating between pages and while Chat is open. Open Grok from a post, use and close the conversation, and confirm the launcher hides again. Turn the toggle off and check restoration.
8. Repeat the additional controls with the installed Minimal Twitter extension enabled. Check pause/reset and navigate between Home, profiles, search, and messages.
9. With Minimal layout on, scroll another user's profile and its content tabs. Confirm Back, name, and the native Follow/Following controls remain pinned and profile search is hidden. Resize below and above 1100px, and check your own profile's native controls. Confirm the removed Unstick and Birthdate controls are absent and their old saved values have no effect.
10. Enable Followers and following and Followers you follow independently and together. Check entire links, labels, mutual-follow avatars, and blank spacing disappear on full profiles and hover cards, while Affiliates and unrelated metadata remain. Toggle each back off and pause/reset.
11. Enable Hide Grok AI summaries and check profile, post, thread, and action-menu summary buttons disappear. Verify the separate Grok navigation/drawer controls and opened conversations still work; disable the summary switch to restore contextual actions.

The release ZIP is ready to load and review. Authenticated behavior and Chrome Web Store acceptance are not claimed as verified. Publish the privacy/support destinations and complete these checks before submitting the package.
