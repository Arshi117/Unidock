import type { Group, UnitKey } from './units';

/** Everything a page can ask the background program to do (D-17). */
export type Command =
  /** The student pressed "Sync now". */
  | { readonly type: 'syncNow' }
  /** The page was opened or looked at again: read, unless that was just done. */
  | { readonly type: 'opened' }
  /** The student moved a unit to the other group (A-15). */
  | {
      readonly type: 'moveUnit';
      readonly unit: UnitKey;
      readonly to: Group;
    };

const isUnitKey = (value: unknown): value is UnitKey =>
  typeof value === 'string' && /^moodle:[1-9]\d*$/.test(value);
const isGroup = (value: unknown): value is Group =>
  value === 'semester' || value === 'completed';

/** A message from a page, or undefined when it is not one of the commands. */
export function readCommand(message: unknown): Command | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message)) return undefined;
  if (message.type === 'syncNow' || message.type === 'opened')
    return { type: message.type };
  if (message.type !== 'moveUnit') return undefined;
  if (!('unit' in message) || !('to' in message)) return undefined;
  const { unit, to } = message;
  return isUnitKey(unit) && isGroup(to)
    ? { type: 'moveUnit', unit, to }
    : undefined;
}
