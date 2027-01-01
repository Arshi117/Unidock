import {
  type MouseEvent,
  type RefObject,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { itemPath, weekPath } from '../core/material';
import {
  around,
  type Entry,
  GROUPS,
  groupOf,
  type Mark,
  marked,
  type ResultGroup,
  siteOf,
} from '../core/search';
import type { UnitKey } from '../core/units';
import type { Hit, Hits, SearchState, watchSearch } from '../store/search';
import { ED_START } from '../university/monash';
import { PLAYERS } from '../university/players';
import { NAMES } from './Announcements';
import { nameOf, useWord } from './Deadlines';
import type { DrawingName } from './drawings';
import { Ink, kindDrawing, kindName } from './ink';
import { useLook } from './look';
import {
  closeCard,
  lessonAddress,
  MoodleLink,
  Panel,
  type Start,
  unitAddress,
  WithCard,
} from './parts';
import { fill, type Texts } from './texts';
import { addressOf, kindOf, titleOf } from './Unit';
import { closedWords, isHere, lessonPath } from './Viewer';

/** So many of a group stand there first, and so many more with each press. */
const FIRST = 5;
const MORE = 25;

/** What the search box and its results share. Nothing of it is kept (P-14). */
export function useSearch(
  place: string,
  watch: typeof watchSearch,
  fail: () => void,
) {
  const isOpen = place === 'search';
  /** What stands in the box, and what of it is looked for. */
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  /** Typed on another page, which the results take the place of. */
  const [typedAt, setTypedAt] = useState<string>();
  const [unit, setUnit] = useState<UnitKey>();
  const [picked, setPicked] = useState<string>();
  /** The page that a result has led to, as long as it stays open. */
  const [ledTo, setLedTo] = useState<string>();
  const [state, setState] = useState<SearchState>();
  // The index is made once it is needed, and then follows every sync.
  const [isWanted, setIsWanted] = useState(isOpen);
  const failed = useRef(fail);
  failed.current = fail;
  useEffect(() => {
    if (isWanted) return watch(setState, () => failed.current());
  }, [isWanted, watch]);
  const isLed = place === ledTo;
  // The box stays quick while the results are on their way.
  const looked = useDeferredValue(asked).trim();
  const found = useMemo(() => state?.find(looked), [state, looked]);
  const { query, hits = [] } = found ?? {};
  useEffect(() => {
    if (isOpen || !isLed) setLedTo(undefined);
  }, [isOpen, isLed]);
  useEffect(() => {
    if (isOpen) setTypedAt(undefined);
  }, [isOpen]);
  const ask = (words: string) => {
    setAsked(words);
    setPicked(undefined);
    if (!isOpen) setUnit(undefined);
    if (words.trim() && !isOpen) location.hash = 'search';
  };
  return {
    /** Whether "Back" leads to the results. */
    isLed,
    box: {
      value: isOpen || isLed || typedAt === place ? typed : '',
      want: () => setIsWanted(true),
      /** While a Chinese word is being put together, its letters are no word. */
      type: (words: string, isComposing: boolean) => {
        setTyped(words);
        setTypedAt(place);
        if (!isComposing) ask(words);
      },
    },
    results: {
      state,
      typed: looked,
      query,
      hits,
      // A unit without any result does not stay chosen.
      unit: hits.some(({ entry }) => entry.unit === unit) ? unit : undefined,
      choose: (unit: UnitKey | undefined) => {
        setUnit(unit);
        setPicked(undefined);
      },
      picked,
      pick: setPicked,
      leadTo: setLedTo,
    },
  };
}
type Results = ReturnType<typeof useSearch>['results'];

/** The results on the left, the chosen one on the right (S-08). */
export function Search({
  state,
  typed,
  query,
  hits,
  unit,
  picked,
  pick,
  leadTo,
  start,
  showAllNews,
}: Results & {
  start: RefObject<Start | undefined>;
  showAllNews: () => void;
}) {
  const { t } = useLook();
  const name = useRef<HTMLHeadingElement>(null);
  /** The preview takes the focus where it stands below the list. */
  const goTo = useRef(false);
  useEffect(() => {
    if (goTo.current) name.current?.focus();
    goTo.current = false;
  });

  const shown = unit ? hits.filter(({ entry }) => entry.unit === unit) : hits;
  const byGroup = Map.groupBy(shown, ({ entry }) => groupOf(entry));
  const groups = GROUPS.flatMap((group) => {
    const rows = byGroup.get(group);
    return rows ? [{ group, rows }] : [];
  });
  const open =
    shown.find(({ entry }) => entry.id === picked) ?? groups[0]?.rows[0];
  const show = ({ entry }: Hit) => {
    if (matchMedia('(width < 1000px)').matches) {
      if (entry === open?.entry) name.current?.focus();
      else goTo.current = true;
    }
    pick(entry.id);
  };
  const isWaiting = !state || state.left > 0;
  return (
    <>
      {state && state.left > 0 && (
        <p className="banner quiet">{fill(t.indexing, { n: state.left })}</p>
      )}
      <div role="status" className="unseen">
        {typed && !isWaiting && fill(t.resultCount, { n: shown.length })}
      </div>
      {!typed || !query || !open ? (
        (!typed || !isWaiting) && (
          <Panel className="notices empty">
            <p>
              {state && !state.isRead ? (
                t.notReadYet
              ) : (
                <>
                  {typed && `${fill(t.noResults, { q: typed })} `}
                  {t.searchCovers}
                </>
              )}
            </p>
          </Panel>
        )
      ) : (
        <div className="feed results">
          <Panel className="notices">
            <div>
              {groups.map(({ group, rows }) => (
                <Group
                  // Other words or another unit start with a short list.
                  key={`${group} ${typed} ${unit}`}
                  group={group}
                  rows={rows}
                  open={open}
                  query={query}
                  show={show}
                />
              ))}
            </div>
          </Panel>
          <Preview
            key={open.entry.id}
            hit={open}
            query={query}
            name={name}
            follow={(to, from) => {
              pick(open.entry.id);
              leadTo(to);
              start.current = from;
              showAllNews();
            }}
          />
        </div>
      )}
    </>
  );
}

/** Which unit the results are of, with how many each has. */
export function ResultFilter({
  hits,
  unit: chosen,
  choose,
}: Pick<Results, 'hits' | 'unit' | 'choose'>) {
  const { t } = useLook();
  const units = [...Map.groupBy(hits, ({ entry }) => entry.unit)]
    .flatMap(([id, all]) =>
      all[0]
        ? {
            id,
            code: all[0].entry.code,
            name: all[0].entry.unitName ?? t.notAUnit,
            n: all.length,
          }
        : [],
    )
    .sort((a, b) => a.code.localeCompare(b.code));
  const all = { id: undefined, code: t.all, name: t.everyUnit, n: hits.length };
  return (
    <div className="filters">
      <WithCard
        label={t.allUnits}
        className="filter"
        cardClass="card menu"
        button={
          <>
            {units.find(({ id }) => id === chosen)?.code ?? t.allUnits}{' '}
            <Ink name="down" className="sign" />
          </>
        }
        buttonProps={{ className: 'button' }}
      >
        {[all, ...units].map(({ id, code, name, n }) => (
          <button
            key={id ?? 'all'}
            type="button"
            aria-pressed={id === chosen}
            onClick={(event) => {
              choose(id);
              closeCard(event);
            }}
          >
            <b>{code}</b>
            <span>{name}</span>
            {n}
          </button>
        ))}
      </WithCard>
    </div>
  );
}

const GROUP_NAMES: Record<ResultGroup, keyof Texts> = {
  units: 'units',
  deadlines: 'deadlines',
  materials: 'materials',
  texts: 'textsFound',
  announcements: 'announcements',
  completed: 'completedUnits',
};

function Group({
  group,
  rows,
  open,
  query,
  show,
}: {
  group: ResultGroup;
  rows: readonly Hit[];
  open: Hit;
  query: Hits['query'];
  show: (hit: Hit) => void;
}) {
  const { t } = useLook();
  const about = useAbout();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [most, setMost] = useState(() => {
    // Back from a result further down, its line is there again.
    const at = rows.indexOf(open);
    return at < FIRST ? FIRST : at + 1;
  });
  /** The button may be gone: go on with the first new line. */
  const goTo = useRef<number>(undefined);
  useEffect(() => {
    if (goTo.current !== undefined)
      list.current?.children[goTo.current]?.querySelector('button')?.focus();
    goTo.current = undefined;
  });
  // A button for a single line more would take as much room as the line.
  const end = rows.length <= most + 1 ? rows.length : most;
  return (
    <>
      <h3 id={id}>
        {t[GROUP_NAMES[group]]}
        {t.comma}
        {rows.length}
      </h3>
      <ul ref={list} aria-labelledby={id}>
        {rows.slice(0, end).map((hit) => {
          const { entry, terms } = hit;
          const { drawing, name, line } = about(entry);
          const words = entry.text
            ? around(entry.text.replaceAll('\n', ' '), query, terms)
            : [];
          return (
            <li key={entry.id}>
              <button
                type="button"
                className="notice"
                aria-current={hit === open}
                onClick={() => show(hit)}
              >
                <span className="icon" aria-hidden="true">
                  <Ink name={drawing} />
                </span>
                <span>
                  <b>
                    <Marks of={marked(name, query, terms)} />
                  </b>
                  <small>
                    {entry.isOver && entry.of.kind !== 'unit' && (
                      <>
                        {t.completed}
                        {t.comma}
                      </>
                    )}
                    {words.some(({ isFound }) => isFound) ? (
                      <Marks of={words} />
                    ) : (
                      line
                    )}
                  </small>
                </span>
                <span className="unit">{entry.code}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {end < rows.length && (
        <button
          type="button"
          className="button more"
          onClick={() => {
            goTo.current = end;
            setMost(end + MORE);
          }}
        >
          {fill(t.showMore, { n: Math.min(rows.length - end, MORE) })}
          <span className="unseen"> {t[GROUP_NAMES[group]]}</span>
        </button>
      )}
    </>
  );
}

function Marks({ of }: { of: readonly Mark[] }) {
  return of.map(({ text, isFound }, n) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: they never move
    isFound ? <mark key={n}>{text}</mark> : text,
  );
}

/** What is said of an entry beside its name. */
function useAbout() {
  const { t, write } = useLook();
  const wordOf = useWord();
  return ({
    of,
    title,
    isOver,
  }: Entry): { drawing: DrawingName; name: string; line: string } => {
    const say = (
      drawing: DrawingName,
      line: readonly (string | false | undefined)[],
      name = title || t.noTitle,
    ) => ({ drawing, name, line: line.filter(Boolean).join(t.comma) });
    switch (of.kind) {
      case 'unit':
        return say('folder', [isOver ? t.completed : t.semester]);
      case 'deadline': {
        const { row } = of;
        return say(
          kindDrawing(row.module),
          [
            kindName(row.module, t),
            row.dates.map(write.dayAndTime).join(` ${t.or} `) || t.withoutDate,
            wordOf(row),
          ],
          nameOf(row, t),
        );
      }
      case 'section':
        return say('page', [of.place.week ? t.section : t.lessonsOnEd]);
      case 'piece': {
        const { piece, place } = of;
        const [drawing, kind] = kindOf(piece);
        return say(
          drawing,
          [
            t[kind],
            titleOf(place, t),
            piece.gone
              ? fill(t.itemGone, { site: 'Moodle' })
              : !piece.open && fill(t.notOpen, { site: 'Moodle' }),
          ],
          title || t.noName,
        );
      }
      case 'file':
        return say('file', [t.file, of.piece.name]);
      case 'lesson': {
        const { lesson, place } = of;
        return say('lesson', [
          t.edLesson,
          titleOf(place, t),
          lesson.due?.at !== undefined && write.dayAndTime(lesson.due.at),
          (lesson.gone || !lesson.open) && closedWords(lesson, t),
        ]);
      }
      case 'lecture':
        return say('play', [
          t.lecture,
          of.lecture.isWaiting
            ? t.noRecordingYet
            : of.lecture.at !== undefined && write.since(of.lecture.at),
        ]);
      case 'text': {
        const { on } = of;
        if ('lesson' in on)
          return say('lesson', [
            on.lesson.name || t.noTitle,
            fill(t.slideOf, { i: on.n, n: on.all }),
          ]);
        return say('page', ['piece' in on ? t.textPage : t.textPart]);
      }
      case 'news':
        return say('letter', [write.since(of.news.postedAt)]);
    }
  };
}

type Way = Readonly<{
  /** Where it opens inside Unidock. */
  address?: string;
  start?: Start;
  /** Its page on its site. */
  path?: string | undefined;
}>;

function wayTo({ of, unit, onEd = 0, isOver }: Entry): Way {
  const materials = unitAddress(unit, 'materials');
  const inWeek = (place: { id: string; week?: { number: number } }): Way => ({
    address: materials,
    start: { week: place.id },
    path: place.week
      ? weekPath(Number(unit.slice('moodle:'.length)), place.week.number)
      : `${ED_START}courses/${onEd}/lessons`,
  });
  switch (of.kind) {
    case 'unit':
      return { address: unitAddress(unit) };
    case 'deadline':
      return { path: of.row.path };
    case 'section':
      return inWeek(of.place);
    case 'piece': {
      const { piece } = of;
      const path = itemPath(piece);
      const isFolder = piece.module === 'folder';
      const opens =
        isFolder || piece.module === 'page' || piece.module === 'resource';
      if (!opens || !piece.open || piece.gone) return { path };
      return {
        address: isFolder ? materials : addressOf(unit, piece),
        start: { id: piece.id, piece },
        path,
      };
    }
    case 'file': {
      const { piece, file } = of;
      if (!piece.open || piece.gone) return { path: file.link };
      return {
        address: addressOf(unit, piece),
        start: { id: piece.id, piece, file },
        path: file.link,
      };
    }
    case 'lesson': {
      const { lesson } = of;
      const path = lessonPath(onEd, lesson.id);
      if (!lesson.open || lesson.gone) return { path };
      return {
        address: lessonAddress(unit, { id: lesson.id }),
        start: { id: `ed:${lesson.id}`, lesson },
        path,
      };
    }
    case 'lecture':
      return {
        address: unitAddress(unit, `video/${of.lecture.id}`),
        path: itemPath({ id: of.tool, module: 'lti' }),
      };
    case 'text': {
      const { on } = of;
      // It is saved already, so nothing is asked for.
      if ('lesson' in on)
        return {
          address: lessonAddress(unit, {
            id: on.lesson.id,
            slide: on.slide.id,
          }),
          path: lessonPath(onEd, on.lesson.id, on.slide.id),
        };
      if ('piece' in on)
        return { address: addressOf(unit, on.piece), path: itemPath(on.piece) };
      const way = inWeek(on.place);
      return { ...way, start: { week: on.place.id, text: of.id } };
    }
    case 'news':
      return {
        // The page with all announcements leaves completed units out.
        address: isOver ? unitAddress(unit, 'announcements') : '#announcements',
        start: { news: of.news.id },
        path: of.news.link,
      };
  }
}

function Preview({
  hit: { entry, terms },
  query,
  name,
  follow,
}: {
  hit: Hit;
  query: Hits['query'];
  name: RefObject<HTMLHeadingElement | null>;
  /** The student opens it inside Unidock. */
  follow: (place: string, start: Start | undefined) => void;
}) {
  const { t } = useLook();
  const about = useAbout()(entry);
  const { address, start, path } = wayTo(entry);
  const id = useId();
  const box = useRef<HTMLElement>(null);
  // A long text shows the place that was found. Only the text itself moves.
  useEffect(() => {
    const mark = box.current?.querySelector('.words mark');
    if (!box.current || !mark) return;
    const { top, height } = box.current.getBoundingClientRect();
    const at = mark.getBoundingClientRect().top - top;
    if (at > height * 0.7) box.current.scrollTop = at - height / 3;
  }, []);
  const site = siteOf(entry);
  const from = site === 'echo360' ? PLAYERS.echo360 : site && NAMES[site];
  return (
    <Panel className="reader">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled by keyboard */}
      <section ref={box} className="scroll" aria-labelledby={id} tabIndex={0}>
        <p className="from">
          {[
            from,
            `${entry.code} ${entry.unitName ?? ''}`.trim(),
            entry.isOver && t.completed,
          ]
            .filter(Boolean)
            .join(t.comma)}
        </p>
        <h2 id={id} ref={name} tabIndex={-1}>
          <Marks of={marked(about.name, query, terms)} />
        </h2>
        <p className="posted">{about.line}</p>
        {entry.text && (
          <div className="words text">
            {entry.text.split('\n').map((line, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they never move
              <p key={n}>
                <Marks of={marked(line, query, terms)} />
              </p>
            ))}
          </div>
        )}
        <div className="actions">
          {address && (
            <a
              className="button"
              href={address}
              onClick={(event: MouseEvent) =>
                isHere(event) && follow(placeIn(address), start)
              }
            >
              {t.open}
            </a>
          )}
          {path && (
            <MoodleLink path={path} className="button">
              {fill(t.openOn, { site: from ?? 'Moodle' })}
            </MoodleLink>
          )}
        </div>
      </section>
    </Panel>
  );
}

/** The page an address is of, as `App` knows it: a unit by its key. */
const placeIn = (address: string) => {
  const [page = '', unit] = address.slice(1).split('/');
  return unit ?? page;
};
