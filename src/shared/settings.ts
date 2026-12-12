export const booleanSettings = {
  minimalLayout: {
    label: 'Minimal layout',
    description:
      'Center content, float Post, and pin profile headers without profile search.',
  },
  followingDefault: {
    label: 'Start on Following',
    description: 'Choose Following when you enter Home.',
  },
  hideTrends: {
    label: 'Hide trends',
    description: 'Remove trends and What’s happening.',
  },
  trendsOnHome: {
    label: 'Keep trends on Home',
    description: 'Keep the trends card when Minimal layout is on.',
  },
  hideReplyCount: { label: 'Reply counts' },
  hideRepostCount: { label: 'Repost counts' },
  hideLikeCount: { label: 'Like counts' },
  hideBookmarkCount: { label: 'Bookmark counts' },
  hideFollowCount: {
    label: 'Followers and following',
    description:
      'Hide follower/following links and the “Not followed by anyone you’re following” message on profiles and hover cards.',
  },
  hideViewCount: { label: 'View counts' },
  hidePromoted: { label: 'Promoted posts' },
  hideSuggestions: { label: 'Follow suggestions' },
  hideTimelineTabs: {
    label: 'Home timeline tabs',
    description: 'Hide For you, Following, and pinned list tabs on Home.',
  },
  hideTimelineBorders: { label: 'Timeline borders' },
  hidePostBorders: { label: 'Post borders' },
  hideLogo: { label: 'Hide the X logo' },
  hideAccountButton: {
    label: 'Hide account button',
    description:
      'Hide your profile avatar and account menu in the left navigation.',
  },
  hideMore: {
    label: 'Hide More',
    description: 'Hide the More (…) menu button in the left navigation.',
  },
  centerNavigation: {
    label: 'Center vertically',
    description: 'Center navigation and your account together.',
  },
  hideUnreadBadge: { label: 'Hide unread badges' },
  hideGrokDrawer: {
    label: 'Hide floating Grok button',
    description: 'Keep Grok available in posts and profiles.',
  },
  openSans: {
    label: 'Open Sans font',
    description: 'A softer, more readable typeface for X.',
  },
  hideGrokSummaries: {
    label: 'Hide Grok AI summaries',
    description: 'Remove summary and explanation buttons across X.',
  },
  hideSearch: { label: 'Hide the sidebar search bar' },
  transparentSearch: { label: 'Transparent search bar' },
  hidePostButton: { label: 'Hide the Post button' },
  hideTitleNotifications: {
    label: 'Hide notifications in the tab title',
  },
  hideVerificationBanner: {
    label: 'Verification banner',
    description: 'Hide the “You aren’t verified yet” prompt on profile pages.',
  },
  hideBio: { label: 'Bio' },
  hideProfessionalCategory: { label: 'Professional category' },
  hideLocation: { label: 'Location' },
  hideWebsite: { label: 'Website' },
  hideAffiliates: { label: 'Affiliates' },
  hideMutualFollowers: { label: 'Followers you follow' },
} as const;

export const navigationItems = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'explore', label: 'Explore', icon: 'search' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'messages', label: 'Messages', icon: 'mail' },
  { id: 'calls', label: 'Calls', icon: 'phone', isNew: true },
  { id: 'bookmarks', label: 'Bookmarks', icon: 'bookmark' },
  { id: 'lists', label: 'Lists', icon: 'list' },
  { id: 'communities', label: 'Communities', icon: 'people' },
  { id: 'grok', label: 'Grok', icon: 'spark' },
  { id: 'premium', label: 'Premium', icon: 'diamond' },
  { id: 'creatorStudio', label: 'Creator Studio', icon: 'studio', isNew: true },
  { id: 'jobs', label: 'Jobs', icon: 'case' },
  { id: 'articles', label: 'Articles', icon: 'article' },
  { id: 'topics', label: 'Topics', icon: 'chat' },
  { id: 'verifiedOrgs', label: 'Verified Orgs', icon: 'building' },
  { id: 'profile', label: 'Profile', icon: 'person' },
] as const;

export type BooleanKey = keyof typeof booleanSettings;
export type NavigationId = (typeof navigationItems)[number]['id'];
type NavigationKey = `hideNav.${NavigationId}`;
export type BooleanSetting = {
  label: string;
  description?: string;
};
export type LabelMode = 'default' | 'always' | 'hover' | 'never';
export type ProfileDefaultPage = 'default' | 'all' | 'photos';
export type Settings = {
  version: 1;
  enabled: boolean;
  timelineWidth: number | null;
  navigationLabels: LabelMode;
  profileDefaultPage: ProfileDefaultPage;
} & Record<BooleanKey, boolean> &
  Record<NavigationKey, boolean>;
type SettingKey = Exclude<keyof Settings, 'version'>;

const STORAGE_PREFIX = 'cleanx.';
const STORAGE_VERSION = `${STORAGE_PREFIX}version`;
const booleanKeys = Object.keys(booleanSettings) as BooleanKey[];
const navigationKeys = navigationItems.map(
  (item) => `hideNav.${item.id}` as NavigationKey,
);
const toggleKeys = [...booleanKeys, ...navigationKeys] as const;
const settingKeys: SettingKey[] = [
  'enabled',
  'timelineWidth',
  'navigationLabels',
  'profileDefaultPage',
  ...toggleKeys,
];
export const timelineWidths = [
  600, 650, 700, 750, 800, 850, 900, 950, 1000,
] as const;

export function defaultSettings(): Settings {
  const flags = Object.fromEntries(
    toggleKeys.map((key) => [key, false]),
  ) as Record<(typeof toggleKeys)[number], boolean>;
  return {
    version: 1,
    enabled: true,
    timelineWidth: null,
    navigationLabels: 'default',
    profileDefaultPage: 'default',
    ...flags,
  };
}

export function normalizeSettings(input: Record<string, unknown>): Settings {
  const output = defaultSettings();
  for (const key of ['enabled', ...toggleKeys] as const) {
    if (typeof input[key] === 'boolean') {
      output[key] = input[key];
    }
  }
  if (
    timelineWidths.includes(
      input.timelineWidth as (typeof timelineWidths)[number],
    )
  ) {
    output.timelineWidth = input.timelineWidth as number;
  }
  if (
    ['default', 'always', 'hover', 'never'].includes(
      input.navigationLabels as string,
    )
  ) {
    output.navigationLabels = input.navigationLabels as LabelMode;
  }
  if (
    ['default', 'all', 'photos'].includes(input.profileDefaultPage as string)
  ) {
    output.profileDefaultPage = input.profileDefaultPage as ProfileDefaultPage;
  }
  return output;
}

export function fromStorage(stored: Record<string, unknown>): Settings {
  return normalizeSettings(
    Object.fromEntries(
      settingKeys.map((key) => [key, stored[`${STORAGE_PREFIX}${key}`]]),
    ),
  );
}

export function countChanges(settings: Settings): number {
  return (
    toggleKeys.filter((key) => settings[key]).length +
    Number(settings.timelineWidth !== null) +
    Number(settings.navigationLabels !== 'default') +
    Number(settings.profileDefaultPage !== 'default')
  );
}

export async function loadSettings(): Promise<Settings> {
  return fromStorage(
    await chrome.storage.local.get(
      settingKeys.map((key) => `${STORAGE_PREFIX}${key}`),
    ),
  );
}

// Separate storage keys prevent unrelated changes from two open settings pages overwriting each other.
export async function saveSettings(
  patch: Partial<Omit<Settings, 'version'>>,
): Promise<void> {
  const normalized = normalizeSettings(patch);
  const changes: Record<string, unknown> = { [STORAGE_VERSION]: 1 };
  for (const key of settingKeys) {
    if (Object.hasOwn(patch, key)) {
      changes[`${STORAGE_PREFIX}${key}`] = normalized[key];
    }
  }
  await chrome.storage.local.set(changes);
}

export async function resetSettings(): Promise<void> {
  await chrome.storage.local.remove([
    STORAGE_VERSION,
    // Retired controls are never read, but Reset also removes old saved values.
    `${STORAGE_PREFIX}hideStickyHeader`,
    `${STORAGE_PREFIX}hideBirthdate`,
    ...settingKeys.map((key) => `${STORAGE_PREFIX}${key}`),
  ]);
}

export function watchSettings(
  callback: (settings: Settings) => void,
  onError: (error: unknown) => void,
): () => void {
  let revision = 0;
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (
      area !== 'local' ||
      !Object.keys(changes).some((key) => key.startsWith(STORAGE_PREFIX))
    ) {
      return;
    }
    const current = ++revision;
    void loadSettings()
      .then((settings) => {
        if (current === revision) {
          callback(settings);
        }
      })
      .catch(onError);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => {
    revision++;
    chrome.storage.onChanged.removeListener(listener);
  };
}
