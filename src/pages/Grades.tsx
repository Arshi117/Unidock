import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import {
  type GradeItem,
  type GradePart,
  mayBeSaved,
  type PartWorth,
  partsOf,
  percentInName,
  readPercent,
  type SavedGrades,
  type SavedWorth,
  sumOf,
  sumOfPercents,
  type Total,
  totalOf,
  type Worth,
} from '../core/grades';
import { MOODLE_ORIGIN } from '../university/monash';
import { Cleaned } from './Cleaned';
import { Ink, KindIcon } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';
import { fill, type Texts } from './texts';

/** More than these stay folded until the student opens them. */
const SHOWN = 3;

const rounded = (digits: number) =>
  new Intl.NumberFormat('en', { maximumFractionDigits: digits });
const exact = rounded(2);
/** What was worked out, such as the total. */
const short = rounded(1);

/**
 * Every mark of a unit, as Moodle's grade page has it, and the course total so
 * far from the percentages that the student saved (P-23, S-06).
 */
export function Grades({
  grades,
  worth,
  path,
  updating,
  save,
}: {
  /** Missing until the page was asked for once. */
  grades: SavedGrades | undefined;
  worth: SavedWorth | undefined;
  /** Where the page is on Moodle. */
  path: string;
  updating: boolean;
  /** Fails when nothing was saved. */
  save: (parts: readonly PartWorth[]) => Promise<void>;
}) {
  const { t, write } = useLook();
  /** What the student has typed, by the part. Missing: nothing is changed. */
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>();
  const [hasFailed, setHasFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const isTyping = typed !== undefined;
  /** Where the keyboard goes on when the form is gone. */
  const then = useRef<'title' | 'opener'>(undefined);
  useEffect(() => {
    if (isTyping) form.current?.querySelector('input')?.focus();
    else if (then.current === 'title') title.current?.focus();
    else if (then.current === 'opener') opener.current?.focus();
    then.current = undefined;
  }, [isTyping]);

  if (!grades && !updating)
    return (
      <Panel className="notices empty">
        <p>{t.notReadYet}</p>
      </Panel>
    );
  const heading = (
    <div className="heading">
      <h2 ref={title} tabIndex={-1}>
        {t.grades}
      </h2>
    </div>
  );
  if (!grades)
    return (
      <Panel className="grades" busy>
        {heading}
        <div className="bars">
          <i />
          <i />
          <i />
          <i />
        </div>
      </Panel>
    );

  const { items, readAt, unread, noPage } = grades;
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
  // The names are looked at again only when the student changes something.
  const parts = partsOf(items, isTyping ? undefined : worth);
  const total = !isTyping && worth ? totalOf(parts, worth) : undefined;
  const link = (
    <MoodleLink path={path} className="button">
      {t.openGrades}
    </MoodleLink>
  );
  const open = (words: string) => (
    <button
      ref={opener}
      type="button"
      className="button"
      onClick={() => {
        setHasFailed(false);
        setTyped(new Map());
      }}
    >
      {words}
    </button>
  );
  const rows = (field?: (part: GradePart) => ReactNode) => (
    <ul>
      {parts.map((part) => (
        <li key={part.id}>
          <PartRow part={part} total={total} page={path} />
          {field?.(part)}
        </li>
      ))}
    </ul>
  );

  if (typed && parts.length > 0) {
    const savedOf = new Map(
      worth?.parts.map(({ id, percent }) => [id, percent]),
    );
    const fields = parts.map((part) => {
      const inName = savedOf.has(part.id) ? undefined : percentInName(part);
      const text =
        typed.get(part.id) ?? String(savedOf.get(part.id) ?? inName ?? '');
      return {
        part: part.id,
        text,
        percent: readPercent(text),
        isFromName: inName !== undefined && !typed.has(part.id),
      };
    });
    const read = fields.flatMap(({ part, percent }) =>
      percent === undefined ? [] : { part, percent },
    );
    const percents = read.map(({ percent }) => percent);
    const isReadable = read.length === fields.length;
    const mayBe = isReadable && mayBeSaved(percents);
    const submit = async () => {
      if (!mayBe) {
        const wrong = fields.findIndex(({ percent }) => percent === undefined);
        form.current?.querySelectorAll('input')[Math.max(wrong, 0)]?.focus();
        return;
      }
      setHasFailed(false);
      try {
        await save(read);
        then.current = 'title';
        setTyped(undefined);
      } catch {
        setHasFailed(true);
      }
    };
    return (
      <Panel className="grades">
        {heading}
        {says && <p className="note">{says}</p>}
        <form
          ref={form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <p className={`note ${mayBe ? '' : 'late'}`} role="status">
            {hasFailed
              ? t.worthFailed
              : !isReadable
                ? t.percentWrong
                : fill(mayBe ? t.addsUpTo : t.percentTooMuch, {
                    n: exact.format(sumOfPercents(percents)),
                  })}
          </p>
          {rows((part) => {
            const field = fields.find((one) => one.part === part.id);
            return (
              field && (
                <PercentField
                  {...field}
                  name={nameOf(part, t)}
                  change={(text) => {
                    setHasFailed(false);
                    setTyped(new Map(typed).set(part.id, text));
                  }}
                />
              )
            );
          })}
          <div className="actions">
            <button type="submit" className="button">
              {t.save}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                then.current = 'opener';
                setTyped(undefined);
              }}
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </Panel>
    );
  }

  const hasNames = parts.some((part) => percentInName(part) !== undefined);
  return (
    <Panel className={`grades ${total ? 'worth' : ''}`}>
      {heading}
      {says && <p className="note">{says}</p>}
      {total && !total.isPartly && parts.length > 0 && (
        <TotalSoFar total={total} items={items} />
      )}
      {parts.length > 0 && (!total || total.isPartly) && (
        <p className="note">
          {total ? t.worthMissing : hasNames ? t.worthInNames : t.worthUnknown}{' '}
          {open(t.addWorth)}
        </p>
      )}
      {total && parts.length > 0 && (
        <div className="grade head" aria-hidden="true">
          <span>{t.worth}</span>
          <span>{t.score}</span>
          <span>{t.points}</span>
        </div>
      )}
      {parts.length > 0 && rows()}
      {(unread || !noPage) && (
        <div className="actions">
          {link}
          {total && !total.isPartly && parts.length > 0 && open(t.changeWorth)}
        </div>
      )}
    </Panel>
  );
}

/** The total, how much of the unit it is about, and what is not in it. */
function TotalSoFar({
  total: { points, marked, sum, leftOut },
  items,
}: {
  total: Total;
  items: readonly GradeItem[];
}) {
  const { t } = useLook();
  const isMarked = items.some(({ mark }) => mark !== undefined);
  return (
    <>
      <div className="total">
        <h3>{t.totalSoFar}</h3>
        {marked > 0 && (
          <p className="big">
            {short.format(points)}
            <small> / 100</small>
          </p>
        )}
        {isMarked ? (
          <p>{fill(t.shareMarked, { n: short.format(marked) })}</p>
        ) : (
          <p className="big">
            <small>{t.nothingMarked}</small>
          </p>
        )}
        {leftOut > 0 && (
          <p>
            {fill(leftOut === 1 ? t.leftOutOne : t.leftOut, { n: leftOut })}
          </p>
        )}
      </div>
      {short.format(sum) !== '100' && (
        <p className="note">{fill(t.notComplete, { n: short.format(sum) })}</p>
      )}
    </>
  );
}

function PercentField({
  name,
  text,
  percent,
  isFromName,
  change,
}: {
  name: string;
  text: string;
  percent: number | undefined;
  isFromName: boolean;
  change: (text: string) => void;
}) {
  const { t } = useLook();
  const hint = useId();
  return (
    <div className="percent">
      <label>
        <span className="unseen">{fill(t.percentOf, { name })}</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={percent === undefined}
          aria-describedby={isFromName ? hint : undefined}
          onChange={(event) => change(event.target.value)}
        />
        <span aria-hidden="true">%</span>
      </label>
      {isFromName && <small id={hint}>{t.fromName}</small>}
    </div>
  );
}

/** One item alone is called by its own name, as its row is (P-34). */
const nameOf = ({ name, items: [first, ...more] }: GradePart, t: Texts) =>
  !name || more.length === 0
    ? first.name
    : 'group' in name
      ? name.group
      : {
          quizzes: t.quizzes,
          attendance: t.attendance,
          other: t.otherActivities,
        }[name.kind];

type RowProps = {
  /** Once the student saved percentages. */
  total: Total | undefined;
  /** Where the grade page is on Moodle. */
  page: string;
};

function PartRow({ part, total, page }: RowProps & { part: GradePart }) {
  const [only, ...more] = part.items;
  return more.length === 0 ? (
    <Line
      item={only}
      total={total}
      // It is the whole part, also when it has no highest mark.
      is={total?.parts.get(part.id)}
      page={page}
    />
  ) : (
    <Together part={part} total={total} page={page} />
  );
}

/** One line of Moodle's page, with what the teacher wrote below it. */
function Line({
  item,
  total,
  is = total?.items.get(item.id),
  page,
}: RowProps & { item: GradeItem; is?: Worth | undefined }) {
  const { module, cmid, feedback } = item;
  return (
    <div className="grade">
      <KindIcon module={module} />
      <b>{item.name}</b>
      <Numbers {...scoreOf(item)} is={total && (is ?? {})} />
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
function Together({ part, total, page }: RowProps & { part: GradePart }) {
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
        <Numbers
          mark={marked === 0 ? undefined : points === undefined ? '' : points}
          max={max}
          is={total && (total.parts.get(part.id) ?? {})}
        />
      </button>
      <ul id={list} hidden={!isOpen}>
        {items.map((item) => (
          <li key={item.id}>
            <Line item={item} total={total} page={page} />
          </li>
        ))}
      </ul>
    </>
  );
}

type Score = Readonly<{
  /** Missing: not marked. Empty: marked, but in no sum. */
  mark: string | number | undefined;
  max?: number | undefined;
}>;

/** A plain number with its highest mark, and all else as Moodle writes it. */
const scoreOf = ({ mark, points, max }: GradeItem): Score =>
  mark !== undefined && points !== undefined && /^[\d.,]+$/.test(mark)
    ? { mark: points, max }
    : { mark };

/** The mark alone, such as "62.5 / 80" or "Satisfactory". */
export function MarkOf({ item }: { item: GradeItem }) {
  const { mark, max } = scoreOf(item);
  return (
    <>
      {typeof mark === 'number' ? exact.format(mark) : mark}
      {max !== undefined && <small> / {exact.format(max)}</small>}
    </>
  );
}

/** The numbers at the right of a row, each with its name for who needs it. */
function Numbers({
  mark,
  max,
  is,
}: Score & {
  /** Missing while there are no percentages. */
  is: Worth | undefined;
}) {
  const { t } = useLook();
  return (
    <>
      {is && (
        <span className="share">
          {is.worth !== undefined && (
            <>
              <i>{t.worth} </i>
              {exact.format(is.worth)}%
            </>
          )}
        </span>
      )}
      <span className="score">
        {mark === undefined ? (
          <small>{t.notMarked}</small>
        ) : (
          mark !== '' && (
            <>
              <span className="unseen">{t.score} </span>
              {typeof mark === 'number' ? exact.format(mark) : mark}
              {max !== undefined && <small> / {exact.format(max)}</small>}
            </>
          )
        )}
      </span>
      {is && (
        <span className="brings">
          {is.brings !== undefined && (
            <>
              <i>{t.points} </i>
              {short.format(is.brings)}
            </>
          )}
        </span>
      )}
    </>
  );
}
