/*
 * What the student sets in Settings (S-09). It stays true that:
 * - a setting changes only by the student's press, through one command; only a
 *   "Keep" ends by itself, when what it was pressed for has changed (P-16);
 * - a zone changes how times are written, never a saved point in time (D-11);
 * - what cannot be understood, or was never set, counts as the default, so a
 *   damaged or newer record never stops a page or the icon;
 * - settings belong to the student at this browser, not to a Moodle or Ed
 *   account, so another account changes nothing about them.
 */

import { clocksDiffer, isZone, type PointInTime } from './time';

/** The languages of Unidock's own words (P-07). */
export type Language = 'en' | 'zh-CN';
export const LANGUAGES: readonly Language[] = ['en', 'zh-CN'];

/** Times are shown as Moodle shows them, whatever zone that is (P-16). */
export const SAME_AS_MOODLE = 'moodle';

export type Settings = Readonly<{
  language: Language;
  /** `SAME_AS_MOODLE`, or the name of the zone of a place. */
  zone: string;
  /** For which two zones the student pressed "Keep"; empty for none. */
  kept: string;
}>;

export const DEFAULTS: Settings = {
  language: 'en',
  zone: SAME_AS_MOODLE,
  kept: '',
};

/**
 * A name such as "Asia/Tokyo". `isZone` alone also takes a whole date with a
 * zone in it, with which no time can be written.
 */
const isPlace = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[A-Za-z][\w+/-]*$/.test(value) &&
  isZone(value);

const keepOf = (shown: string, computer: string) => `${shown} ${computer}`;

/** For each setting, whether a value is one it can have. */
const CAN_BE: {
  [Name in keyof Settings]: (value: unknown) => value is Settings[Name];
} = {
  language: (value): value is Language =>
    LANGUAGES.some((one) => one === value),
  zone: (value): value is string => value === SAME_AS_MOODLE || isPlace(value),
  kept: (value): value is string => {
    if (typeof value !== 'string') return false;
    const zones = value.split(' ');
    return value === '' || (zones.length === 2 && zones.every(isPlace));
  },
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
  return CAN_BE[known](value)
    ? ({ name: known, value } as SettingChange)
    : undefined;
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

export type Zones = Readonly<{
  /** The one all times are written in. */
  shown: string;
  /** Of the Moodle account, when it is known. */
  moodle?: string;
  computer: string;
  /** Not all are one zone, so each time says its own (P-16 rule 2). */
  named: boolean;
  /** Whose clocks an opened deadline shows as well: Moodle's comes first. */
  others: readonly string[];
  /** Why to tell the student that the computer shows another time (rule 3). */
  notice?: 'asMoodle' | 'still' | 'three' | 'unknown';
  /** What "Use" chooses: the setting with which times follow the computer. */
  use: string;
  /** What "Keep" saves. */
  keep: string;
}>;

/** Which zone times are shown in, and what is to be said about it (P-16). */
export function zonesOf(
  { zone, kept }: Settings,
  moodle: string | undefined,
  computer: string,
  now: PointInTime,
): Zones {
  const differ = (a: string, b: string) => clocksDiffer(a, b, now);
  const shown = zone === SAME_AS_MOODLE ? (moodle ?? computer) : zone;
  const moodleDiffers = moodle !== undefined && differ(moodle, shown);
  const computerDiffers = differ(computer, shown);
  const isHome = moodle !== undefined && !differ(moodle, computer);
  const keep = keepOf(shown, computer);
  const notice = !moodle
    ? 'unknown'
    : !moodleDiffers
      ? 'asMoodle'
      : isHome
        ? 'still'
        : 'three';
  return {
    shown,
    ...(moodle ? { moodle } : {}),
    computer,
    named: moodle === undefined || moodleDiffers || computerDiffers,
    others: [
      ...(moodleDiffers ? [moodle] : []),
      ...(computerDiffers && !(moodleDiffers && isHome) ? [computer] : []),
    ],
    ...(computerDiffers && kept !== keep ? { notice } : {}),
    use: isHome ? SAME_AS_MOODLE : computer,
    keep,
  };
}

/** Whether a "Keep" was pressed for zones that are not these any more. */
export const isLapsed = (
  { zone, kept }: Settings,
  { moodle, keep }: Zones,
): boolean =>
  kept !== '' &&
  kept !== keep &&
  (zone !== SAME_AS_MOODLE || moodle !== undefined);
