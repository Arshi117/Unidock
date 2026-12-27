import { expect, test } from 'vitest';
import { unitCode } from './monash';

test('the unit code is found in the forms Moodle uses', () => {
  expect(unitCode('ABC1234_S2_2026')).toBe('ABC1234');
  expect(unitCode('ABC1234 - S2 2026')).toBe('ABC1234');
  expect(unitCode('ABC1234-XYZ5678_S1_2026')).toBe('ABC1234/XYZ5678');
  expect(unitCode('MUM_ABC1234_ABC1234')).toBe('ABC1234');
  expect(unitCode('hub', 'Boats ABC1234')).toBe('ABC1234');
  // And in those Ed uses.
  expect(unitCode('ABC1234 2026 S2')).toBe('ABC1234');
  expect(unitCode('ABC1234/XYZ5678 S1 2026')).toBe('ABC1234/XYZ5678');
});

test('a page that is no unit has no code', () => {
  expect(unitCode('lounge', 'Sailors’ lounge 2026')).toBeUndefined();
  expect(unitCode('ABC12345', 'XABC1234')).toBeUndefined();
  expect(unitCode('ABC77**', 'Tutors')).toBeUndefined();
});
