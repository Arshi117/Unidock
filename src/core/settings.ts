/*
 * What the student sets in Settings (S-09). It stays true that:
 * - a setting changes only by the student's press, through one command;
 * - what cannot be understood, or was never set, counts as the default, so a
 *   damaged or newer record never stops a page or the icon;
 * - settings belong to the student at this browser, not to a Moodle or Ed
 *   account, so another account changes nothing about them.
 */

/** The languages of Unidock's own words (P-07). */
export type Language = 'en' | 'zh-CN';
export const LANGUAGES: readonly Language[] = ['en', 'zh-CN'];

export type Settings = Readonly<{ language: Language }>;

export const DEFAULTS: Settings = { language: 'en' };

/** For each setting, whether a value is one it can have. */
const CAN_BE: {
  [Name in keyof Settings]: (value: unknown) => value is Settings[Name];
} = {
  language: (value): value is Language =>
    LANGUAGES.some((one) => one === value),
};

/** One setting with its new value. */
export type SettingChange = {
  [Name in keyof Settings]: Readonly<{ name: Name; value: Settings[Name] }>;
}[keyof Settings];

/** One setting with a value it can have, or undefined when it is not that. */
export function readChange(
  name: unknown,
  value: unknown,
): SettingChange | undefined {
  if (typeof name !== 'string' || !Object.hasOwn(CAN_BE, name))
    return undefined;
  const known = name as keyof Settings;
  return CAN_BE[known](value) ? { name: known, value } : undefined;
}

/** The settings as saved, one record for each that was ever changed. */
export type SavedSetting = Readonly<{ id: string; value: unknown }>;

export function readSettings(saved: readonly SavedSetting[]): Settings {
  const known = saved.flatMap(({ id, value }) => readChange(id, value) ?? []);
  return {
    ...DEFAULTS,
    ...Object.fromEntries(known.map(({ name, value }) => [name, value])),
  };
}
