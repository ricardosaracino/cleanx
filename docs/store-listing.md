# Chrome Web Store release guide

## Listing copy

**Name:** CleanX

**Short description:** Make X your own. Customize your timeline, navigation, and profiles with simple, optional controls.

**Detailed description:**

Make room for what matters on X.

CleanX gives you simple controls for a calmer interface. Choose exactly what to change, with a dark settings panel and clear, individual switches. Nothing changes until you turn a customization on.

- Simplify your timeline: choose a width from 600–1000px, remove borders, hide distractions, and start on Following.
- Choose your navigation: hide menu items, including Calls and Creator Studio, and control labels and badges.
- Refine the interface: use Open Sans, hide Grok AI summary buttons, adjust the search bar, and hide notification counts in the browser tab.
- Clean up profiles: pin the native profile header with Minimal layout, and hide bios, locations, websites, follower/following links, and mutual-follow summaries on profiles and hover cards.
- Pause at any time or reset everything to its original defaults.

Your settings stay in local browser storage. No analytics, account connection, or remote font requests. CleanX can run alongside Minimal Twitter; leave overlapping controls at their defaults when using both.

Works on desktop Chrome. CleanX is an independent project and is not affiliated with X.

## Privacy and permission fields

**Single purpose:** Let users customize the appearance and visible interface elements of X in their browser.

**Storage justification:** Save the user's selected customization preferences locally and apply changes across open X tabs.

**Site access justification:** Content scripts access x.com, twitter.com, and mobile.twitter.com only to apply the user's selected visual customizations.

**Data handling:** Website content is processed locally to identify interface elements. No profile, post, or browsing content is retained or transmitted. Only user-selected preferences are stored locally. No analytics or advertising identifiers are collected.

**Remote code:** None. Scripts, styles, and fonts are packaged with the extension.

**Privacy policy URL:** Publish `docs/privacy-policy.md` at a stable public URL and use that URL in the dashboard. The packaged privacy page is also available from CleanX settings.

## Submission assets

Run `npm run package` and `npm run screenshots` to generate:

- `release/cleanx-0.1.5.zip` and its SHA-256 checksum.
- `release/store-icon128.png`.
- Five 1280×800 screenshots in `release/screenshots/`, including separate profile and count-control views.
- A separate 500×590 popup preview for development; use the 1280×800 images for the listing.

The screenshots show the actual extension settings with sample preferences enabled. The extension's installation defaults remain neutral.

## Reviewer instructions

1. Install CleanX and visit X in a signed-in account. No separate CleanX account is required.
2. Open the extension. Confirm the initial page is unchanged, then enable individual controls.
3. On a profile, enable Bio or Website. Confirm the matching profile field disappears and returns when switched off.
4. Test Calls and Creator Studio where those entries are available for the account.
5. Test pause and reset. The choices should persist after reopening settings or restarting Chrome.

Version 0.1.5 keeps profile headers pinned and hides profile search with desktop Minimal layout. It includes an optional Grok AI summary switch, displays Reply/Repost/Like counts directly below View counts, and places Followers and following in Profile. Follower links and mutual-follow blocks disappear completely, including empty wrapper spacing. The current build supports 600–1000px timeline widths and a 500px popup, with corrected column clipping and loader placement. The former Unstick and Birthdate controls are removed and their stored values are ignored; other preferences remain saved. No permissions or storage-schema migrations were added.

## Before submission

Complete the authenticated checks in `docs/validation.md`, publish the privacy URL and support destination, then upload the ZIP through the publisher's Chrome Web Store account. This repository does not submit or publish the extension automatically.

References: [publishing](https://developer.chrome.com/docs/webstore/publish), [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), and [store images](https://developer.chrome.com/docs/webstore/images).
