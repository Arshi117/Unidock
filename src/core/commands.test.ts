import { expect, test } from 'vitest';
import { readCommand } from './commands';

test('only the listed commands are understood', () => {
  expect(readCommand({ type: 'syncNow', more: 1 })).toEqual({
    type: 'syncNow',
  });
  for (const other of [undefined, null, 'syncNow', {}, { type: 'deleteAll' }])
    expect(readCommand(other)).toBeUndefined();
});
