import { expect, test } from 'vitest';
import { badgeTitle, fill, texts } from './texts';

test('the same places are filled in every language', () => {
  const places = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(texts.en) as (keyof typeof texts.en)[])
    expect([key, places(texts['zh-CN'][key])]).toEqual([
      key,
      places(texts.en[key]),
    ]);
});

test('a value is put in as it is, and an unknown place stays', () => {
  expect(fill('{n} of {m}', { n: '$&' })).toBe('$& of {m}');
});

test('the icon says what it counts, and never that nothing is due', () => {
  const title = (due: number, unread: number) =>
    badgeTitle(texts.en, { due, unread });
  expect(title(1, 0)).toBe('Unidock. 1 due in the next 7 days');
  expect(title(0, 1)).toBe('Unidock. 1 unread announcement');
  expect(title(3, 2)).toBe(
    'Unidock. 2 unread announcements, 3 due in the next 7 days',
  );
  expect(title(0, 0)).toBe('Unidock');
  expect(badgeTitle(texts.en, undefined)).toContain('not known');
});

test('the icon speaks the chosen language', () => {
  const t = texts['zh-CN'];
  expect(badgeTitle(t, { due: 3, unread: 1 })).toBe(
    'Unidock. 1 条未读公告，未来 7 天内有 3 项截止',
  );
  expect(badgeTitle(t, undefined)).toBe(`Unidock. ${t.badgeUnknown}`);
});
