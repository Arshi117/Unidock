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
  expect(badgeTitle(texts.en, 1)).toBe('Unidock. 1 due in the next 7 days');
  expect(badgeTitle(texts.en, 3)).toBe('Unidock. 3 due in the next 7 days');
  expect(badgeTitle(texts.en, 0)).toBe('Unidock');
  expect(badgeTitle(texts.en, undefined)).toContain('not known');
});
