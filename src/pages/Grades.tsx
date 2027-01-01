import { useId, useState } from 'react';
import {
  type GradeItem,
  type GradePart,
  partsOf,
  type SavedGrades,
  sumOf,
} from '../core/grades';
import { MOODLE_ORIGIN } from '../university/monash';
import { Cleaned } from './Cleaned';
import { Heading } from './Deadlines';
import { Ink, KindIcon } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';
import { fill, type Texts } from './texts';

/** More than these stay folded until the student opens them. */
const SHOWN = 3;

/** Every mark of a unit, as Moodle's grade page has it (P-23, S-06). */
export function Grades({
  grades,
  path,
  updating,
}: {
  /** Missing until the page was asked for once. */
  grades: SavedGrades | undefined;
  /** Where the page is on Moodle. */
  path: string;
  updating: boolean;
}) {
  const { t, write } = useLook();
  if (!grades && !updating)
    return (
      <Panel className="notices empty">
        <p>{t.notReadYet}</p>
      </Panel>
    );
  if (!grades)
    return (
      <Panel className="grades" busy>
        <Heading n={0}>{t.grades}</Heading>
        <div className="bars">
          <i />
          <i />
          <i />
          <i />
        </div>
      </Panel>
    );
  const { items, readAt, unread, noPage } = grades;
  const parts = partsOf(items);
  // Without a word that it was read, an empty page says nothing (P-21).
  const says = unread
    ? readAt !== undefined && items.length > 0
      ? fill(t.gradesOld, { time: write.since(readAt) })
      : t.gradesFailed
    : noPage
      ? t.noGradePage
      : items.length === 0
        ? t.noGrades
        : undefined;
  return (
    <Panel className="grades">
      <Heading n={0}>{t.grades}</Heading>
      {says && <p className="note">{says}</p>}
      {parts.length > 0 && (
        <ul>
          {parts.map((part) => (
            <li key={part.id}>
              {part.items.length === 1 ? (
                <Line item={part.items[0]} page={path} />
              ) : (
                <Together part={part} page={path} />
              )}
            </li>
          ))}
        </ul>
      )}
      {(unread || !noPage) && (
        <div className="actions">
          <MoodleLink path={path} className="button">
            {t.openGrades}
          </MoodleLink>
        </div>
      )}
    </Panel>
  );
}

const nameOf = ({ name, items: [first] }: GradePart, t: Texts) =>
  !name
    ? first.name
    : 'group' in name
      ? name.group
      : {
          quizzes: t.quizzes,
          attendance: t.attendance,
          other: t.otherActivities,
        }[name.kind];

/** One line of Moodle's page, with what the teacher wrote below it. */
function Line({ item, page }: { item: GradeItem; page: string }) {
  const { module, cmid, feedback } = item;
  return (
    <div className="grade">
      <KindIcon module={module} />
      <b>{item.name}</b>
      <Score {...scoreOf(item)} />
      {feedback && (
        <Cleaned
          html={feedback}
          link={
            new URL(
              module && cmid ? `/mod/${module}/view.php?id=${cmid}` : page,
              MOODLE_ORIGIN,
            ).href
          }
          site="Moodle"
        />
      )}
    </div>
  );
}

/** Several items that have one percentage together. */
function Together({ part, page }: { part: GradePart; page: string }) {
  const { t } = useLook();
  const { items } = part;
  const [isOpen, setIsOpen] = useState(items.length <= SHOWN);
  const list = useId();
  const { marked, points, max } = sumOf(items);
  return (
    <>
      <button
        type="button"
        className="grade"
        aria-expanded={isOpen}
        aria-controls={list}
        onClick={() => setIsOpen(!isOpen)}
      >
        <KindIcon module={items[0].module} />
        <span>
          <b>
            {nameOf(part, t)} <Ink name="down" className="sign" />
          </b>
          <small>{fill(t.markedOf, { n: marked, m: items.length })}</small>
        </span>
        <Score
          mark={marked === 0 ? undefined : points === undefined ? '' : points}
          max={max}
        />
      </button>
      <ul id={list} hidden={!isOpen}>
        {items.map((item) => (
          <li key={item.id}>
            <Line item={item} page={page} />
          </li>
        ))}
      </ul>
    </>
  );
}

type Shown = Readonly<{
  /** Missing: not marked. Empty: marked, but in no sum. */
  mark: string | number | undefined;
  max?: number | undefined;
}>;

/** A plain number with its highest mark, and all else as Moodle writes it. */
const scoreOf = ({ mark, points, max }: GradeItem): Shown =>
  mark !== undefined && points !== undefined && /^[\d.,]+$/.test(mark)
    ? { mark: points, max }
    : { mark };

const short = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const written = (value: string | number) =>
  typeof value === 'number' ? short.format(value) : value;

function Score({ mark, max }: Shown) {
  const { t } = useLook();
  return (
    <span className="score">
      {mark === undefined ? (
        <small>{t.notMarked}</small>
      ) : (
        mark !== '' && (
          <>
            <span className="unseen">{t.score} </span>
            {written(mark)}
            {max !== undefined && <small> / {written(max)}</small>}
          </>
        )
      )}
    </span>
  );
}
