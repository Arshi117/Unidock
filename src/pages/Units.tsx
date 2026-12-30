import { type RefObject, useEffect, useState } from 'react';
import type { Command } from '../core/commands';
import type { Group, SortedUnit, UnitKey } from '../core/units';
import type { Overview } from '../store/moodle';
import { Heading } from './Deadlines';
import { useLook } from './look';
import { Panel, unitAddress } from './parts';
import { fill } from './texts';

type Props = {
  units: NonNullable<Overview['units']>;
  send: (command: Command) => Promise<void>;
  /** Takes the focus when no unit is left beside the one that moved. */
  title: RefObject<HTMLElement | null>;
};

const OTHER: Record<Group, Group> = {
  semester: 'completed',
  completed: 'semester',
};

type Moved = Readonly<{
  unit: SortedUnit;
  to: Group;
  /** The next one in the group it left, or the one before. */
  next: UnitKey | undefined;
}>;

/** Manage units (S-11): two groups, and one button to move a unit. */
export function Units({ units, send, title }: Props) {
  const { t } = useLook();
  const [moved, setMoved] = useState<Moved>();
  const [failed, setFailed] = useState<SortedUnit>();
  const arrived =
    moved && units[moved.to].some((unit) => unit.id === moved.unit.id);

  // The button that was pressed is gone: go on with the next unit.
  useEffect(() => {
    if (!moved || !arrived) return;
    const next = moved.next && document.getElementById(moved.next);
    if (document.activeElement === document.body)
      (next || title.current)?.focus();
  }, [moved, arrived, title]);

  const move = async (unit: SortedUnit, from: Group) => {
    const to = OTHER[from];
    const group = units[from];
    const n = group.findIndex((one) => one.id === unit.id);
    setFailed(undefined);
    setMoved({ unit, to, next: (group[n + 1] ?? group[n - 1])?.id });
    try {
      await send({ type: 'moveUnit', unit: unit.id, to });
    } catch {
      setMoved(undefined);
      setFailed(unit);
    }
  };

  const box = (group: Group) => (
    <Panel>
      <Heading n={units[group].length}>{t[group]}</Heading>
      <ul>
        {units[group].map((unit) => (
          <li key={unit.id}>
            <Name unit={unit} dated={group === 'completed'} />
            <button
              type="button"
              id={unit.id}
              className="button"
              onClick={() => move(unit, group)}
            >
              {group === 'semester' ? t.moveToCompleted : t.moveBack}
              <span className="unseen">
                {' '}
                {unit.code} {unit.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
  return (
    <>
      <div role="status">
        {failed && (
          <p className="banner">{fill(t.moveFailed, { unit: failed.code })}</p>
        )}
        {moved && arrived && (
          <span className="unseen">
            {fill(t.isNowIn, { unit: moved.unit.code, group: t[moved.to] })}
          </span>
        )}
      </div>
      <div className="units">
        {box('semester')}
        {box('completed')}
      </div>
    </>
  );
}

function Name({ unit, dated }: { unit: SortedUnit; dated: boolean }) {
  const { t, write } = useLook();
  const where =
    unit.on.length > 1
      ? t.onBoth
      : unit.on.includes('ed')
        ? t.onEd
        : t.onMoodle;
  return (
    <span>
      <a href={unitAddress(unit.id)}>
        <b>{unit.code}</b> {unit.name}
      </a>
      <small>{where}</small>
      {dated && unit.updated !== undefined && (
        <small>{fill(t.updated, { time: write.since(unit.updated) })}</small>
      )}
    </span>
  );
}
