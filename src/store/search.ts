import { Dexie } from 'dexie';
import MiniSearch, { type Query as Tree } from 'minisearch';
import type { SavedText, SavedWeek } from '../core/material';
import {
  type Entry,
  entriesOf,
  type Findable,
  hasHan,
  isHan,
  mistakesIn,
  type Query,
  queryOf,
  type SavedIndex,
  type Terms,
  termsIn,
} from '../core/search';
import { edUnit, type UnitKey } from '../core/units';
import { type Database, openDatabase } from './database';
import { readOverview } from './moodle';

/** One result, with what is needed to mark the words it was found by. */
export type Hit = Readonly<{ entry: Entry; terms: Terms }>;
export type Hits = Readonly<{ query: Query; hits: readonly Hit[] }>;

/** Counted up when words are cut in another way: then all is made again. */
const VERSION = 1;

/** Short enough to keep, and different when the text is. */
function signOf(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let n = 0; n < text.length; n++) {
    const code = text.charCodeAt(n);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${text.length}.${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

type Doc = Readonly<{ id: string; title: string; text: string }>;
const OPTIONS = {
  fields: ['title', 'text'],
  tokenize: termsIn,
  processTerm: (term: string) => term,
  searchOptions: {
    tokenize: (term: string) => [term],
    boost: { title: 3 },
  },
};

/** What an index has to do with a word that was typed. */
const treeOf = ({ words, han, isLoose }: Query): Tree => ({
  combineWith: 'AND',
  queries: [
    ...words.map((word) => ({
      queries: [word],
      prefix: true,
      fuzzy: isLoose && mistakesIn(word),
    })),
    // Where the browser split it in another place, its signs are found.
    ...han.map((word) => ({
      combineWith: 'OR' as const,
      queries: [
        word,
        {
          combineWith: isLoose ? ('OR' as const) : ('AND' as const),
          queries: [...word],
        },
      ],
    })),
  ],
});

/**
 * The index in the memory of the page (D-14). It takes what the store holds
 * now, goes through what is new in small steps, and can be asked at any time.
 */
export function makeIndex(saved?: SavedIndex) {
  let index = new MiniSearch<Doc>(OPTIONS);
  let signs = new Map<string, string>();
  let entries: ReadonlyMap<string, Entry> = new Map();
  /** Where each stands in its unit, so that equal hits come as on its page. */
  let places = new Map<string, number>();
  let signOfNow = new Map<string, string>();
  let waiting: string[] = [];
  if (saved?.version === VERSION && saved.sum === signOf(saved.index))
    try {
      const before = MiniSearch.loadJSON<Doc>(saved.index, OPTIONS);
      if (
        before.documentCount === saved.signs.length &&
        saved.signs.every(([id]) => before.has(id))
      ) {
        index = before;
        signs = new Map(saved.signs);
      }
    } catch {
      // It is made again from the store.
    }

  const look = (query: Query): Hit[] =>
    index
      .search(treeOf(query))
      .sort(
        (a, b) =>
          b.score - a.score ||
          (places.get(a.id) ?? 0) - (places.get(b.id) ?? 0),
      )
      .flatMap(({ id, match, terms }) => {
        const entry = entries.get(id);
        // One that has changed is found again once it was read anew.
        if (!entry || signs.get(id) !== signOfNow.get(id)) return [];
        const { title, text = '', isNamedElsewhere } = entry;
        if (!hasHan(query, title, text)) return [];
        const isInText =
          query.han.some((run) => hasHan({ ...query, han: [run] }, text)) ||
          Object.entries(match).some(
            ([term, fields]) => !isHan(term) && fields.includes('text'),
          );
        return isNamedElsewhere && !isInText
          ? []
          : { entry, terms: new Set(terms) };
      });

  return {
    /**
     * What there is to find now. What is gone is found no more. True when the
     * index is no longer as it was saved. While another account is signed in
     * nothing is found, and the index stays for the one it belongs to.
     */
    take(now: ReadonlyMap<string, Entry>, isOurs = true): boolean {
      entries = now;
      places = new Map([...now.keys()].map((id, n) => [id, n]));
      signOfNow = new Map(
        [...now].map(([id, { title, text = '' }]) => [
          id,
          signOf(`${title}\n${text}`),
        ]),
      );
      waiting = [];
      if (!isOurs) return false;
      let isChanged = false;
      for (const [id, sign] of signs)
        if (signOfNow.get(id) !== sign) {
          index.discard(id);
          signs.delete(id);
          isChanged = true;
        }
      waiting = [...now.keys()].filter((id) => !signs.has(id));
      return isChanged || waiting.length > 0;
    },
    /** How many entries still wait. */
    left: () => waiting.length,
    /** At least one, and on for about as long as the eye does not notice. */
    step(time = 12) {
      const until = performance.now() + time;
      let done = 0;
      while (
        done < waiting.length &&
        (done === 0 || performance.now() < until)
      ) {
        const id = waiting[done++] as string;
        const { title, text = '' } = entries.get(id) as Entry;
        index.add({ id, title, text });
        signs.set(id, signOfNow.get(id) as string);
      }
      waiting = waiting.slice(done);
    },
    /** Small mistakes are allowed only when nothing fits without them. */
    find(typed: string): Hits {
      const query = queryOf(typed);
      if (query.words.length + query.han.length === 0)
        return { query, hits: [] };
      const hits = look(query);
      if (hits.length > 0) return { query, hits };
      const loose = queryOf(typed, true);
      return { query: loose, hits: look(loose) };
    },
    toSave(): SavedIndex {
      const text = JSON.stringify(index);
      return {
        id: 'index',
        version: VERSION,
        index: text,
        signs: [...signs],
        sum: signOf(text),
      };
    },
  };
}
export type SearchIndex = ReturnType<typeof makeIndex>;

/** What the page knows of the search. */
export type SearchState = Readonly<{
  /** False before the first read of Moodle: nothing is there to look in. */
  isRead: boolean;
  /** How many entries are not in the index yet. */
  left: number;
  find: (typed: string) => Hits;
}>;

/** What is read for it. Quiz questions, answers and marks are not among it. */
const sourcesIn = (database: Database) => [
  database.units,
  database.items,
  database.dates,
  database.sites,
  database.moves,
  database.courses,
  database.feeds,
  database.ticks,
  database.announcements,
  database.material,
  database.weeks,
  database.texts,
  database.lessons,
  database.slides,
  database.tools,
];

/**
 * All that is saved and can be found. Undefined before the first read of
 * Moodle, and while another account is signed in (P-17).
 */
export const readFindable = (
  database: Database,
): Promise<Findable | undefined> =>
  database.transaction('r', sourcesIn(database), async () => {
    // These come first, as in `readStocks`.
    const [materials, weeks, texts, lists, slides, tools, news] =
      await Promise.all([
        database.material.toArray(),
        database.weeks.toArray(),
        database.texts.toArray(),
        database.lessons.toArray(),
        database.slides.toArray(),
        database.tools.toArray(),
        database.announcements.toArray(),
      ]);
    const { units, lists: deadlines } = await readOverview(database);
    if (!units) return undefined;
    const of = <T extends { unit: UnitKey }>(all: readonly T[]) => {
      const groups = Map.groupBy(all, ({ unit }) => unit);
      return (unit: UnitKey) => groups.get(unit) ?? [];
    };
    const weeksOf = of<SavedWeek>(weeks);
    const textsOf = of<SavedText>(texts);
    const slidesOf = of(slides);
    const toolsOf = of(tools);
    const material = [...units.semester, ...units.completed].map(
      ({ id, onEd }) => {
        const saved = materials.find((one) => one.id === id);
        const course = onEd === undefined ? undefined : edUnit(onEd);
        const list = lists.find((one) => one.id === course);
        const shelf = saved && {
          unitId: Number(id.slice('moodle:'.length)),
          sections: saved.sections,
          weeks: new Map(weeksOf(id).map((week) => [week.number, week])),
          texts: new Map(textsOf(id).map((text) => [text.id, text])),
        };
        const ed = course &&
          list && {
            courseId: onEd ?? 0,
            list,
            slides: new Map(slidesOf(course).map((one) => [one.id, one])),
            // Nothing of these is found, so nothing of them is read.
            quizzes: new Map(),
            tasks: new Map(),
          };
        return [id, { shelf, ed, tools: toolsOf(id) }] as const;
      },
    );
    return { units, lists: deadlines, material: new Map(material), news };
  });

const NOTHING: ReadonlyMap<string, Entry> = new Map();
/** A sync saves many times a second. The index follows at most this often. */
const REST = 1000;
const wait = (time = 0) => new Promise<void>((done) => setTimeout(done, time));

/**
 * Makes the index and keeps it as the store is. Calls `show` after each step,
 * so what is ready can be found already. Gives back how to stop.
 */
export function watchSearch(
  show: (state: SearchState) => void,
  fail: (error: unknown) => void,
): () => void {
  let isOver = false;
  let isOld = true;
  let wake = () => {};
  const changed = (parts: object) => {
    // What it saves itself is no news.
    if (Object.keys(parts).every((part) => part.includes('/search/'))) return;
    isOld = true;
    wake();
  };
  const run = async (database: Database) => {
    // A damaged or missing one is made again.
    const saved = await database.search.get('index').catch(() => undefined);
    const index = makeIndex(saved);
    while (!isOver) {
      isOld = false;
      const findable = await readFindable(database);
      const hasChanged = index.take(
        findable ? entriesOf(findable) : NOTHING,
        findable !== undefined,
      );
      const tell = () => {
        if (!isOver)
          show({
            isRead: findable !== undefined,
            left: index.left(),
            find: index.find,
          });
      };
      tell();
      // Each word of it makes the page search again, so not after each step.
      let told = performance.now();
      while (index.left() > 0 && !isOver) {
        index.step();
        if (index.left() === 0 || performance.now() - told > 250) {
          tell();
          told = performance.now();
        }
        await wait();
      }
      // It can always be made again, so a full disk only costs time here.
      if (hasChanged && !isOver)
        await database.search.put(index.toSave()).catch(() => {});
      await wait(REST);
      if (!isOld && !isOver)
        await new Promise<void>((done) => {
          wake = done;
        });
    }
  };
  Dexie.on('storagemutated', changed);
  const opening = openDatabase();
  opening
    .then((database) => run(database).finally(() => database.close()))
    .catch((error) => {
      if (!isOver) fail(error);
    });
  return () => {
    isOver = true;
    Dexie.on.storagemutated.unsubscribe(changed);
    wake();
  };
}
