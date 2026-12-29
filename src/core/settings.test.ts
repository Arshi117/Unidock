import { expect, test } from 'vitest';
import { DEFAULTS, readSettings } from './settings';

test('nobody has chosen yet: English', () => {
  expect(readSettings([])).toEqual({ language: 'en' });
  expect(DEFAULTS).toEqual(readSettings([]));
});

test('what was chosen holds', () => {
  expect(readSettings([{ id: 'language', value: 'zh-CN' }])).toEqual({
    language: 'zh-CN',
  });
});

test('a value or a setting this version does not know changes nothing', () => {
  for (const value of ['ms', 'EN', 'toString', '', undefined, null, 5, {}])
    expect(readSettings([{ id: 'language', value }])).toEqual(DEFAULTS);
  expect(readSettings([{ id: 'colour', value: 'zh-CN' }])).toEqual(DEFAULTS);
});
