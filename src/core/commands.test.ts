import { expect, test } from 'vitest';
import { readCommand } from './commands';

test('only the listed commands are understood', () => {
  expect(readCommand({ type: 'syncNow', more: 1 })).toEqual({
    type: 'syncNow',
  });
  expect(readCommand({ type: 'opened' })).toEqual({ type: 'opened' });
  for (const other of [undefined, null, 'syncNow', {}, { type: 'deleteAll' }])
    expect(readCommand(other)).toBeUndefined();
});

test('a unit is moved only by its key and to one of the two groups', () => {
  const move = { type: 'moveUnit', unit: 'moodle:101', to: 'completed' };
  expect(readCommand({ ...move, more: 1 })).toEqual(move);
  expect(readCommand({ ...move, to: 'semester' })).toBeDefined();
  for (const wrong of [
    { to: 'hidden' },
    { to: undefined },
    { unit: 101 },
    { unit: '101' },
    { unit: 'moodle:' },
    { unit: 'moodle:0' },
    { unit: 'other:101' },
  ])
    expect(readCommand({ ...move, ...wrong })).toBeUndefined();
});
