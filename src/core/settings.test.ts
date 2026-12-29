import { describe, expect, test } from 'vitest';
import {
  DEFAULTS,
  isLapsed,
  readSettings,
  SAME_AS_MOODLE,
  zonesOf,
} from './settings';
import { pointInTime } from './time';

test('nobody has chosen yet: English, and the time of Moodle', () => {
  expect(readSettings([])).toEqual({
    language: 'en',
    zone: SAME_AS_MOODLE,
    kept: '',
  });
  expect(DEFAULTS).toEqual(readSettings([]));
});

test('what was chosen holds', () => {
  const chosen = {
    language: 'zh-CN',
    zone: 'Asia/Kuala_Lumpur',
    kept: 'Asia/Kuala_Lumpur Australia/Melbourne',
  };
  const saved = Object.entries(chosen).map(([id, value]) => ({ id, value }));
  expect(readSettings(saved)).toEqual(chosen);
});

test('a value or a setting this version does not know changes nothing', () => {
  for (const id of ['language', 'zone', 'kept'])
    for (const value of ['ms', 'EN', 'toString', undefined, null, 5, {}])
      expect(readSettings([{ id, value }])).toEqual(DEFAULTS);
  expect(readSettings([{ id: 'colour', value: 'zh-CN' }])).toEqual(DEFAULTS);
});

test('a zone is one that the browser can write times in', () => {
  for (const value of [
    'Asia/Nowhere',
    '',
    // Read as a zone by one part of the browser, and refused by another.
    '20260101T000000Z',
    '2026-01-01T00:00[Asia/Tokyo]',
  ])
    expect(readSettings([{ id: 'zone', value }])).toEqual(DEFAULTS);
});

describe('which zone times are shown in (P-16)', () => {
  const MELBOURNE = 'Australia/Melbourne';
  const MALAYSIA = 'Asia/Kuala_Lumpur';
  const LONDON = 'Europe/London';
  const NOW = pointInTime(Date.parse('2026-10-13T22:41:00Z'));
  const zones = (
    zone: string,
    moodle: string | undefined,
    computer: string,
    kept = '',
  ) => zonesOf({ ...DEFAULTS, zone, kept }, moodle, computer, NOW);

  test('all in one zone: nothing is named and nothing is said', () => {
    const all = zones(SAME_AS_MOODLE, MELBOURNE, MELBOURNE);
    expect(all).toMatchObject({ shown: MELBOURNE, named: false, others: [] });
    expect(all.notice).toBeUndefined();
    // Two names for the same clocks are one zone.
    const same = zones(SAME_AS_MOODLE, MALAYSIA, 'Asia/Singapore');
    expect(same).toMatchObject({ named: false, others: [] });
    expect(same.notice).toBeUndefined();
  });

  test('abroad: the time of Moodle, named, with the computer’s beside it', () => {
    expect(zones(SAME_AS_MOODLE, MELBOURNE, MALAYSIA)).toMatchObject({
      shown: MELBOURNE,
      named: true,
      others: [MALAYSIA],
      notice: 'asMoodle',
      use: MALAYSIA,
    });
  });

  test('abroad, with the place chosen: no notice, but still both clocks', () => {
    const chosen = zones(MALAYSIA, MELBOURNE, MALAYSIA);
    expect(chosen).toMatchObject({
      shown: MALAYSIA,
      named: true,
      others: [MELBOURNE],
    });
    expect(chosen.notice).toBeUndefined();
  });

  test('back home with the old choice: one press leads back to Moodle’s time', () => {
    expect(zones(MALAYSIA, MELBOURNE, MELBOURNE)).toMatchObject({
      shown: MALAYSIA,
      named: true,
      others: [MELBOURNE],
      notice: 'still',
      use: SAME_AS_MOODLE,
    });
  });

  test('three zones: the opened deadline has all three clocks', () => {
    expect(zones(LONDON, MELBOURNE, MALAYSIA)).toMatchObject({
      shown: LONDON,
      others: [MELBOURNE, MALAYSIA],
      notice: 'three',
      use: MALAYSIA,
    });
  });

  test('Moodle’s zone is not known: every time is named, and no other is claimed', () => {
    const unknown = zones(SAME_AS_MOODLE, undefined, MALAYSIA);
    expect(unknown).toMatchObject({ shown: MALAYSIA, named: true, others: [] });
    expect(unknown.notice).toBeUndefined();
    expect(zones(LONDON, undefined, MALAYSIA)).toMatchObject({
      shown: LONDON,
      named: true,
      others: [MALAYSIA],
      notice: 'unknown',
      use: MALAYSIA,
    });
  });

  test('"Keep" holds until the computer’s zone or the one shown changes', () => {
    const { keep } = zones(SAME_AS_MOODLE, MELBOURNE, MALAYSIA);
    expect(readSettings([{ id: 'kept', value: keep }]).kept).toBe(keep);
    const kept = zones(SAME_AS_MOODLE, MELBOURNE, MALAYSIA, keep);
    expect(kept.notice).toBeUndefined();
    expect(kept.named).toBe(true);
    expect(zones(SAME_AS_MOODLE, MELBOURNE, LONDON, keep).notice).toBe(
      'asMoodle',
    );
    expect(zones(LONDON, MELBOURNE, MALAYSIA, keep).notice).toBe('three');
  });

  test('a "Keep" that no longer fits is forgotten, so it does not come back', () => {
    const { keep } = zones(SAME_AS_MOODLE, MELBOURNE, MALAYSIA);
    const lapsed = (zone: string, moodle: string | undefined, here: string) =>
      isLapsed(
        { ...DEFAULTS, zone, kept: keep },
        zones(zone, moodle, here, keep),
      );
    expect(lapsed(SAME_AS_MOODLE, MELBOURNE, MALAYSIA)).toBe(false);
    expect(lapsed(SAME_AS_MOODLE, MELBOURNE, MELBOURNE)).toBe(true);
    expect(lapsed(MALAYSIA, MELBOURNE, MALAYSIA)).toBe(true);
    // Before anything was read nobody can tell.
    expect(lapsed(SAME_AS_MOODLE, undefined, MALAYSIA)).toBe(false);
    expect(
      isLapsed(DEFAULTS, zones(SAME_AS_MOODLE, MELBOURNE, MELBOURNE)),
    ).toBe(false);
  });
});
