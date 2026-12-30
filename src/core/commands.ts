import { readChange, type SettingChange } from './settings';
import type { Group, UnitKey } from './units';

/**
 * What the small script on Ed's site tells the background program: the sign-in
 * that Ed's page keeps, or null when there is none (D-06).
 */
export type EdSignIn = Readonly<{ type: 'edSignIn'; token: string | null }>;

/** Three parts of letters, digits, - and _, so it fits in one header. */
export const isEdToken = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 4096 &&
  /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value);

/** A message from that script, or undefined when it is anything else. */
export function readEdSignIn(message: unknown): EdSignIn | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message) || message.type !== 'edSignIn') return undefined;
  if (!('token' in message)) return undefined;
  const { token } = message;
  return token === null || isEdToken(token)
    ? { type: 'edSignIn', token }
    : undefined;
}

/** Everything a page can ask the background program to do (D-17). */
export type Command =
  /** The student pressed "Sync now". */
  | { readonly type: 'syncNow' }
  /** The page was opened: read, unless that was just done. */
  | { readonly type: 'opened' }
  /** It is looked at again. The same, but no tab opens for it (D-09). */
  | { readonly type: 'lookedAt' }
  /** The same inside a completed unit: this one alone (P-18). */
  | { readonly type: 'syncUnit'; readonly unit: UnitKey }
  /** The student opened a text page or a folder: read it now (P-15). */
  | {
      readonly type: 'readItem';
      readonly unit: UnitKey;
      readonly item: `moodle:${number}`;
    }
  /** The student moved a unit to the other group (A-15). */
  | {
      readonly type: 'moveUnit';
      readonly unit: UnitKey;
      readonly to: Group;
    }
  /**
   * The student pressed "Mark done", or "Undo" after it (P-26). It is kept in
   * Unidock only.
   */
  | {
      readonly type: 'markDone';
      readonly item: string;
      readonly done: boolean;
    }
  /** The student chose something in Settings (S-09). */
  | (Readonly<{ type: 'changeSetting' }> & SettingChange);

const isUnitKey = (value: unknown): value is UnitKey =>
  typeof value === 'string' && /^(moodle|ed):[1-9]\d*$/.test(value);
const isGroup = (value: unknown): value is Group =>
  value === 'semester' || value === 'completed';
const isItem = (value: unknown): value is `moodle:${number}` =>
  typeof value === 'string' && /^moodle:[1-9]\d*$/.test(value);

/** A message from a page, or undefined when it is not one of the commands. */
export function readCommand(message: unknown): Command | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message)) return undefined;
  if (
    message.type === 'syncNow' ||
    message.type === 'opened' ||
    message.type === 'lookedAt'
  )
    return { type: message.type };
  if (message.type === 'markDone') {
    if (!('item' in message) || !('done' in message)) return undefined;
    const { item, done } = message;
    return isItem(item) && typeof done === 'boolean'
      ? { type: 'markDone', item, done }
      : undefined;
  }
  if (message.type === 'changeSetting') {
    if (!('name' in message) || !('value' in message)) return undefined;
    const change = readChange(message.name, message.value);
    return change && { type: 'changeSetting', ...change };
  }
  if (message.type === 'readItem') {
    if (!('unit' in message) || !('item' in message)) return undefined;
    const { unit, item } = message;
    return isUnitKey(unit) && isItem(item)
      ? { type: 'readItem', unit, item }
      : undefined;
  }
  if (message.type === 'syncUnit')
    return 'unit' in message && isUnitKey(message.unit)
      ? { type: 'syncUnit', unit: message.unit }
      : undefined;
  if (message.type !== 'moveUnit') return undefined;
  if (!('unit' in message) || !('to' in message)) return undefined;
  const { unit, to } = message;
  return isUnitKey(unit) && isGroup(to)
    ? { type: 'moveUnit', unit, to }
    : undefined;
}
