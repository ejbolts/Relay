// The settings pages. Apart from the search index, so a page's name does not need all of it.

export const SETTINGS_GROUP_LABELS = {
  training: 'Training',
  appearance: 'Appearance',
  notifications: 'Notifications',
  account: 'Account & privacy',
  data: 'Data & connections',
  help: 'Help & about',
} as const;
export type SettingsGroupId = keyof typeof SETTINGS_GROUP_LABELS;

export function isSettingsGroupId(id: string | undefined): id is SettingsGroupId {
  return id !== undefined && Object.hasOwn(SETTINGS_GROUP_LABELS, id);
}
