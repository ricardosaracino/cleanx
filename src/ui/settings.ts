import {
  type BooleanKey,
  type BooleanSetting,
  booleanSettings,
  countChanges,
  defaultSettings,
  type LabelMode,
  loadSettings,
  navigationItems,
  type ProfileDefaultPage,
  resetSettings,
  saveSettings,
  type Settings,
  timelineWidths,
  watchSettings,
} from '../shared/settings.ts';
import { icon } from './icons.ts';

const find = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
let settings = defaultSettings();
let pendingWrites: Promise<void> = Promise.resolve();

function row(key: BooleanKey): string {
  const spec: BooleanSetting = booleanSettings[key];
  return `<div class="setting-row"><div class="setting-copy"><label class="setting-label" for="${key}">${spec.label}</label>${spec.description ? `<span class="setting-description" id="${key}-help">${spec.description}</span>` : ''}</div><input type="checkbox" role="switch" class="switch" id="${key}" data-setting="${key}" ${spec.description ? `aria-describedby="${key}-help"` : ''}></div>`;
}

function section(
  id: string,
  title: string,
  symbol: Parameters<typeof icon>[0],
  content: string,
  note = '',
): string {
  return `<section class="settings-section" aria-labelledby="heading-${id}"><div class="section-header"><h2 id="heading-${id}">${icon(symbol)}${title}</h2>${note}</div>${content}</section>`;
}

function render(): void {
  const minWidth = timelineWidths[0];
  const maxWidth = timelineWidths[timelineWidths.length - 1];
  const width = `<div class="width-control"><div class="width-heading"><label for="timelineWidth">Timeline width</label><output class="width-value" id="width-value" for="timelineWidth">Default</output><button class="default-button" id="width-default" aria-label="Restore default timeline width">Default</button></div><input type="range" id="timelineWidth" min="${minWidth}" max="${maxWidth}" step="50" value="700" aria-describedby="width-help"><div class="range-labels" id="width-help"><span>${minWidth} px</span><span>${maxWidth} px</span></div></div>`;
  const nav = navigationItems
    .map(
      (item) =>
        `<button class="nav-toggle" data-navigation="${item.id}" aria-label="Hide ${item.label}" aria-pressed="false" title="Hide ${item.label}"><span class="nav-glyph">${icon(item.icon)}${'isNew' in item ? '<span class="new-dot"></span>' : ''}</span><span class="nav-label">${item.label}</span></button>`,
    )
    .join('');
  const labels = `<div class="label-mode"><fieldset><legend>Navigation labels</legend><div class="segments">${Object.entries(
    { default: 'Default', always: 'Labels', hover: 'On hover', never: 'Icons' },
  )
    .map(
      ([value, label]) =>
        `<label class="segment"><input type="radio" name="navigationLabels" value="${value}"><span>${label}</span></label>`,
    )
    .join('')}</div></fieldset></div>`;
  const profilePage = `<div class="label-mode profile-default"><fieldset aria-describedby="profile-default-help"><legend>Default profile page</legend><div class="segments">${Object.entries(
    { default: 'Default', all: 'Posts All', photos: 'Photos' },
  )
    .map(
      ([value, label]) =>
        `<label class="segment"><input type="radio" name="profileDefaultPage" value="${value}"><span>${label}</span></label>`,
    )
    .join(
      '',
    )}</div></fieldset><p class="profile-intro" id="profile-default-help">Choose the starting view for your next profile visit. Default follows X.</p></div>`;

  find('sections').innerHTML =
    section(
      'timeline',
      'Timeline',
      'sliders',
      `<div class="card">${width}${(['minimalLayout', 'followingDefault', 'hideTrends', 'trendsOnHome'] as BooleanKey[]).map((key) => row(key)).join('')}</div><h3 class="subheading">Hide distractions</h3><div class="card">${(['hideViewCount', 'hideReplyCount', 'hideRepostCount', 'hideLikeCount', 'hideBookmarkCount', 'hidePromoted', 'hideSuggestions', 'hideTimelineTabs', 'hideTimelineBorders', 'hidePostBorders'] as BooleanKey[]).map((key) => row(key)).join('')}</div>`,
    ) +
    section(
      'navigation',
      'Left Navigation',
      'list',
      `<div class="card nav-card"><p class="nav-help">Select the items you’d like to hide.</p><div class="nav-grid">${nav}</div><div class="nav-options">${row('hideLogo')}${row('hideAccountButton')}${row('hideMore')}${labels}${row('centerNavigation')}${row('hideUnreadBadge')}${row('hideGrokDrawer')}</div></div>`,
      '<span class="section-note">2 new controls</span>',
    ) +
    section(
      'interface',
      'Interface',
      'eye',
      `<div class="card">${(['openSans', 'hideGrokSummaries', 'hideSearch', 'transparentSearch', 'hidePostButton', 'hideTitleNotifications'] as BooleanKey[]).map((key) => row(key)).join('')}</div>`,
    ) +
    section(
      'profile',
      'Profile',
      'person',
      `<div class="card">${profilePage}${row('hideVerificationBanner')}</div><div class="card profile-details"><p class="profile-intro">Hide details on profile pages and hover cards.</p>${(['hideBio', 'hideProfessionalCategory', 'hideLocation', 'hideWebsite', 'hideFollowCount', 'hideAffiliates', 'hideMutualFollowers'] as BooleanKey[]).map((key) => row(key)).join('')}</div>`,
      '<span class="new-badge">NEW</span>',
    );

  find('open-options').innerHTML = icon('arrow');
  find('welcome-icon').innerHTML = icon('spark');
  find('privacy-link').insertAdjacentHTML('afterbegin', icon('lock'));
  find('version').textContent = `v${chrome.runtime.getManifest().version}`;
}

function syncUI(): void {
  find<HTMLInputElement>('enabled').checked = settings.enabled;
  find('status-dot').classList.toggle('paused', !settings.enabled);
  const count = countChanges(settings);
  find('master-description').textContent = settings.enabled
    ? `${count} customization${count === 1 ? '' : 's'} enabled`
    : 'Paused. Your choices are saved.';
  find('welcome').hidden = count !== 0;
  for (const input of document.querySelectorAll<HTMLInputElement>(
    '[data-setting]',
  )) {
    input.checked = settings[input.dataset.setting as BooleanKey];
  }
  find<HTMLInputElement>('trendsOnHome').disabled =
    !settings.minimalLayout || settings.hideTrends;
  find<HTMLInputElement>('transparentSearch').disabled = settings.hideSearch;
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-navigation]',
  )) {
    button.setAttribute(
      'aria-pressed',
      String(
        settings[`hideNav.${button.dataset.navigation}` as keyof Settings],
      ),
    );
  }
  find<HTMLInputElement>('timelineWidth').value = String(
    settings.timelineWidth ?? 700,
  );
  find('width-value').textContent =
    settings.timelineWidth === null ? 'Default' : `${settings.timelineWidth}px`;
  for (const input of document.querySelectorAll<HTMLInputElement>(
    '[name=navigationLabels]',
  )) {
    input.checked = input.value === settings.navigationLabels;
  }
  for (const input of document.querySelectorAll<HTMLInputElement>(
    '[name=profileDefaultPage]',
  )) {
    input.checked = input.value === settings.profileDefaultPage;
  }
}

function status(message: string, isError = false): void {
  find('save-status').textContent = message;
  find('save-status').classList.toggle('error', isError);
}

function reportError(): void {
  status('Couldn’t save. Reopen settings and try again.', true);
}

function update(patch: Partial<Omit<Settings, 'version'>>): void {
  settings = { ...settings, ...patch };
  syncUI();
  status('Saving…');
  pendingWrites = pendingWrites
    .then(async () => {
      await saveSettings(patch);
      status('Saved · Changes apply automatically');
    })
    .catch(async () => {
      reportError();
      try {
        settings = await loadSettings();
        syncUI();
      } catch {
        /* Keep the error visible. */
      }
    });
}

async function init(): Promise<void> {
  render();
  settings = await loadSettings();
  syncUI();
  find<HTMLInputElement>('enabled').disabled = false;
  find<HTMLButtonElement>('reset').disabled = false;
  find('sections').setAttribute('aria-busy', 'false');
  watchSettings((next) => {
    settings = next;
    syncUI();
  }, reportError);
  find('enabled').addEventListener('change', (event) =>
    update({ enabled: (event.target as HTMLInputElement).checked }),
  );
  document
    .querySelectorAll<HTMLInputElement>('[data-setting]')
    .forEach((input) =>
      input.addEventListener('change', () =>
        update({ [input.dataset.setting!]: input.checked }),
      ),
    );
  document
    .querySelectorAll<HTMLButtonElement>('[data-navigation]')
    .forEach((button) =>
      button.addEventListener('click', () => {
        const key =
          `hideNav.${button.dataset.navigation}` as `hideNav.${(typeof navigationItems)[number]['id']}`;
        update({ [key]: !settings[key] });
      }),
    );
  find<HTMLInputElement>('timelineWidth').addEventListener('input', (event) => {
    find('width-value').textContent =
      `${(event.target as HTMLInputElement).value}px`;
  });
  find('timelineWidth').addEventListener('change', (event) =>
    update({ timelineWidth: Number((event.target as HTMLInputElement).value) }),
  );
  find('width-default').addEventListener('click', () =>
    update({ timelineWidth: null }),
  );
  document
    .querySelectorAll<HTMLInputElement>('[name=navigationLabels]')
    .forEach((input) =>
      input.addEventListener('change', () =>
        update({ navigationLabels: input.value as LabelMode }),
      ),
    );
  document
    .querySelectorAll<HTMLInputElement>('[name=profileDefaultPage]')
    .forEach((input) =>
      input.addEventListener('change', () =>
        update({ profileDefaultPage: input.value as ProfileDefaultPage }),
      ),
    );
  find('reset').addEventListener('click', () => {
    pendingWrites = pendingWrites
      .then(async () => {
        await resetSettings();
        settings = defaultSettings();
        syncUI();
        status('Defaults restored · No customizations enabled');
      })
      .catch(reportError);
  });
  find('open-options').addEventListener('click', () => {
    void chrome.runtime.openOptionsPage().catch(reportError);
  });
}

void init().catch(() => {
  status(
    'Settings couldn’t load. Reload the extension and reopen this page.',
    true,
  );
});
