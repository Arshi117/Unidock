import { expect, test } from 'vitest';
import { readCommand, readEdSignIn } from './commands';

test('only the listed commands are understood', () => {
  expect(readCommand({ type: 'syncNow', more: 1 })).toEqual({
    type: 'syncNow',
  });
  expect(readCommand({ type: 'opened' })).toEqual({ type: 'opened' });
  expect(readCommand({ type: 'lookedAt' })).toEqual({ type: 'lookedAt' });
  for (const other of [undefined, null, 'syncNow', {}, { type: 'deleteAll' }])
    expect(readCommand(other)).toBeUndefined();
});

test('Ed’s script can say one thing: the sign-in, or that there is none', () => {
  const token = 'made-up.sign-in.nobody';
  const message = { type: 'edSignIn', token };
  expect(readEdSignIn({ ...message, more: 1 })).toEqual(message);
  expect(readEdSignIn({ type: 'edSignIn', token: null })).toEqual({
    type: 'edSignIn',
    token: null,
  });
  for (const wrong of [
    undefined,
    token,
    { type: 'edSignIn' },
    { type: 'syncNow', token },
    ...['', 'one', 'a.b', 'a.b.c\r\nX: y', `a.b.${'c'.repeat(5000)}`, 5].map(
      (other) => ({ type: 'edSignIn', token: other }),
    ),
  ])
    expect(readEdSignIn(wrong)).toBeUndefined();
  // And no page can say it.
  expect(readCommand(message)).toBeUndefined();
});

test('a unit is moved only by its key and to one of the two groups', () => {
  const move = { type: 'moveUnit', unit: 'moodle:101', to: 'completed' };
  expect(readCommand({ ...move, more: 1 })).toEqual(move);
  expect(readCommand({ ...move, to: 'semester' })).toBeDefined();
  expect(readCommand({ ...move, unit: 'ed:9001' })).toBeDefined();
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

test('only an item of Moodle is marked done, or not done', () => {
  const mark = { type: 'markDone', item: 'moodle:1031', done: true };
  expect(readCommand({ ...mark, more: 1 })).toEqual(mark);
  expect(readCommand({ ...mark, done: false })).toBeDefined();
  for (const wrong of [
    { done: undefined },
    { done: 'yes' },
    { item: 1031 },
    { item: 'moodle:0' },
    { item: 'moodle:1031#1' },
    { item: 'ed:1031' },
  ])
    expect(readCommand({ ...mark, ...wrong })).toBeUndefined();
});

test('a setting is changed only by its name and to a value it can have', () => {
  const change = { type: 'changeSetting', name: 'language', value: 'zh-CN' };
  expect(readCommand({ ...change, more: 1 })).toEqual(change);
  expect(readCommand({ ...change, value: 'en' })).toBeDefined();
  for (const value of ['moodle', 'Europe/London'])
    expect(readCommand({ ...change, name: 'zone', value })).toBeDefined();
  expect(readCommand({ ...change, name: 'kept', value: '' })).toBeDefined();
  for (const wrong of [
    { name: 'colour' },
    { name: 'toString' },
    { name: undefined },
    { value: 'ms' },
    { value: 'toString' },
    { value: undefined },
    { value: ['en'] },
    { name: 'zone', value: 'Asia/Nowhere' },
    { name: 'zone', value: 'en' },
    { name: 'kept', value: 'Asia/Tokyo' },
  ])
    expect(readCommand({ ...change, ...wrong })).toBeUndefined();
});

test('an item is opened only by its number on Moodle, in a unit', () => {
  const open = { type: 'readItem', unit: 'moodle:101', item: 'moodle:11' };
  expect(readCommand({ ...open, more: 1 })).toEqual(open);
  for (const item of [undefined, 11, 'moodle:0', 'ed:11', 'moodle:11&x=1'])
    expect(readCommand({ ...open, item })).toBeUndefined();
  expect(readCommand({ ...open, unit: 'boats' })).toBeUndefined();
});

test('one unit is read alone only by its key', () => {
  const alone = { type: 'syncUnit', unit: 'moodle:101' };
  expect(readCommand({ ...alone, more: 1 })).toEqual(alone);
  expect(readCommand({ ...alone, unit: 'ed:9001' })).toBeDefined();
  for (const unit of [undefined, 101, '101', 'moodle:0', 'moodle:1 or 2'])
    expect(readCommand({ ...alone, unit })).toBeUndefined();
});
