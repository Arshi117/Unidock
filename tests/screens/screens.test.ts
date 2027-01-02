import { AxeBuilder } from '@axe-core/playwright';
import {
  type Browser,
  chromium,
  type ElementHandle,
  type Page,
} from 'playwright-core';
import { build, type PreviewServer, preview } from 'vite';
import { afterAll, test as anyTest, beforeAll, describe, expect } from 'vitest';
import { ED_FILES } from '../../src/core/announcements';
import { SUPPORT } from '../../src/university/support';
import {
  ED_SCREENS,
  type FILES,
  FILM,
  LECTURE,
  NEWS_SCREENS,
  NOW,
  ONE_SCREENS,
  PANOPTO,
  REFUSED,
  SCREENS,
  type ScreenName,
  SEARCH_SCREENS,
  SETTINGS_SCREENS,
  SLIDES_AT,
  SUPPORT_SCREENS,
  TEXTS_AT,
  TODAY_SCREENS,
  UNIT_SCREENS,
  VIDEO_SCREENS,
} from './made-up';

const HOUR = 60 * 60_000;
const DAY = NOW;
const NIGHT = NOW + 11 * HOUR;

let server: PreviewServer;
let browser: Browser;
let address: string;

beforeAll(async () => {
  // Built and shown under the rules of the extension's own page.
  const page = {
    root: 'tests/screens',
    configFile: false,
    logLevel: 'error',
    oxc: { jsx: { runtime: 'automatic' } },
    build: {
      // Parts that run at the same time (-t) each need a place of their own.
      outDir: `../../output/screens${import.meta.env.SCREENS_PART ?? ''}`,
      emptyOutDir: true,
    },
  } as const;
  await build(page);
  server = await preview({
    ...page,
    preview: {
      host: '127.0.0.1',
      port: 0,
      headers: {
        'content-security-policy':
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://learning.monash.edu/pluginfile.php/ https://d25zr1xy094zys.cloudfront.net https://static.au.edusercontent.com https://i.ytimg.com https://monash.au.panopto.com/Panopto/PublicAPI/ https://s-cloudfront.cdn.au.panopto.com https://content.echo360.net.au; font-src 'self'; frame-src blob: https://echo360.net.au https://monash.au.panopto.com https://www.youtube-nocookie.com",
      },
    },
  });
  address = server.resolvedUrls?.local[0] ?? '';
  // The Edge that is installed, so that no other browser is downloaded.
  browser = await chromium.launch({
    channel: 'msedge',
    // Also what gets past a test's own network finds no real site.
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

type Way = Readonly<{
  now?: number;
  language?: 'en' | 'zh-CN';
  zone?: string;
  /** The place chosen in Settings. */
  chosen?: string;
  width?: number;
  height?: number;
  calm?: boolean;
  /** The page, when it is not the one that belongs to the state. */
  at?:
    | 'today'
    | 'deadlines'
    | 'announcements'
    | 'units'
    | 'settings'
    | 'search'
    | 'support'
    | `unit/${string}`;
  /** The lesson to open, by the place it stands in, and a slide of it. */
  lesson?: readonly [place: string, lesson: string, slide?: string];
  /** What is typed into the search box. */
  typed?: string;
  /** What the sites of videos answer when asked for a picture. */
  picture?: () => keyof typeof COVERS | undefined;
  /** Takes down each picture that was asked for, and the page it names. */
  asked?: string[];
}>;

const ONLY_ON_ED = new Set<ScreenName>([
  'unitOnlyOnEd',
  'unitEdLessons',
  'unitEdDates',
  'unitNoLessons',
]);

/**
 * Waits until the slide with this title is there. A press changes the address,
 * and the page follows a moment later. A press that does nothing ends here.
 */
const onSlide = (page: Page, title = '') =>
  page
    .locator('.viewer h2:focus', { hasText: title })
    .waitFor({ timeout: 5000 });

/** The search box, which stands beside every page. */
const box = (page: Page) => page.getByRole('searchbox');
/** Types something into it, and waits until the results are of it. */
async function look(page: Page, words: string) {
  await box(page).fill(words);
  await page.waitForFunction(
    (words) => {
      const said = document.querySelector('main [role=status].unseen');
      const shown = document.querySelector('.results, .empty');
      return (
        location.hash === '#search' &&
        shown &&
        (/\d/.test(said?.textContent ?? '') ||
          document.querySelector('.banner')) &&
        (document.querySelector('.results mark') ||
          shown.textContent.includes(words))
      );
    },
    words,
    { timeout: 5000 },
  );
}

async function openPage(screen: ScreenName, way: Way = {}): Promise<Page> {
  const { language = 'en', zone = 'Australia/Melbourne', calm = true } = way;
  const context = await browser.newContext({
    viewport: { width: way.width ?? 1440, height: way.height ?? 860 },
    timezoneId: zone,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  // No test ever reaches a real site (D-18).
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(address)) return route.continue();
    if (url.startsWith(ED_FILES) && !url.endsWith('/missing'))
      return route.fulfill(PICTURE);
    if (PICTURES.some((place) => url.startsWith(place))) {
      const { referer = '' } = route.request().headers();
      way.asked?.push(`${url} ${referer}`.trim());
      const picture = way.picture?.();
      if (picture) return route.fulfill(drawn(COVERS[picture]));
    }
    if (PLAYERS.some((player) => url.startsWith(player)))
      return route.fulfill(MADE_UP_PLAYER);
    return route.abort();
  });
  const page = await context.newPage();
  const faults: string[] = [];
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy'))
      faults.push(message.text());
  });
  await page.clock.setFixedTime(way.now ?? DAY);
  const { chosen = '' } = way;
  const asked = new URLSearchParams({ screen, language, zone, chosen });
  const at =
    way.at ??
    (screen in SEARCH_SCREENS
      ? 'search'
      : screen in SUPPORT_SCREENS
        ? 'support'
        : screen in VIDEO_SCREENS
          ? 'unit/moodle:1/videos'
          : screen in ONE_SCREENS
            ? `unit/${ONLY_ON_ED.has(screen) ? 'ed:903' : 'moodle:1'}${screen.startsWith('unitGrades') ? '/grades' : ''}`
            : screen in UNIT_SCREENS
              ? 'units'
              : screen in NEWS_SCREENS
                ? 'announcements'
                : screen in SETTINGS_SCREENS
                  ? 'settings'
                  : screen in TODAY_SCREENS
                    ? 'today'
                    : 'deadlines');
  await page.goto(`${address}?${asked}#${at}`);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (way.typed) await look(page, way.typed);
  if (way.lesson) {
    const [place, lesson, slide] = way.lesson;
    await page.locator('.week-list button', { hasText: place }).click();
    await page.locator('.week-items a', { hasText: lesson }).click();
    await onSlide(page);
    if (slide && (way.width ?? 1440) <= 800)
      await page.locator('.slides h2 button').click();
    if (slide) {
      await page.locator('.slides li', { hasText: slide }).click();
      await onSlide(page, slide);
    }
  }
  expect(faults).toEqual([]);
  return page;
}

/** Where Echo360 shows the lecture that the tests open. */
const PLAYER = `https://echo360.net.au/lesson/${encodeURIComponent(LECTURE)}/classroom`;
const PLAYERS = [
  PLAYER,
  'https://www.youtube-nocookie.com/embed/',
  'https://monash.au.panopto.com/Panopto/Pages/Embed.aspx?',
];
/** Like YouTube's, it says what is wrong only once it was asked. */
const MADE_UP_PLAYER = {
  contentType: 'text/html',
  body: `<!doctype html><html lang="en"><title>Made up</title><main><h1>Player</h1><button>Pause</button></main><script>
addEventListener('message', ({ data, source }) => {
  if (JSON.parse(data).event === 'listening' && location.pathname.endsWith('/${REFUSED}'))
    source.postMessage('{"event":"onError","info":150}', '*');
});
</script></html>`,
};
/** A lesson with videos between its texts. */
const FILMS_AT = 'unit/moodle:1/lesson/571';
const LECTURE_AT = `unit/moodle:1/video/${LECTURE}` as const;

/** Where the sites keep the pictures of videos (D-23). */
const PICTURES = [
  'https://i.ytimg.com/vi/',
  'https://monash.au.panopto.com/Panopto/PublicAPI/SessionPreviewImage?id=',
  'https://content.echo360.net.au/',
];
const COVERS = {
  white:
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#fff"/></svg>',
  black:
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180"/></svg>',
  busy: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><pattern id="p" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#fff"/><path d="M0 0h3v3H0zM3 3h3v3H3z"/><path d="M3 0h3v3H3z" fill="#d22"/></pattern><rect width="320" height="180" fill="url(#p)"/></svg>',
  /** What YouTube gives for a video that is gone. */
  none: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="#999"/></svg>',
};
const drawn = (body: string) => ({ contentType: 'image/svg+xml', body });

const PICTURE = {
  contentType: 'image/svg+xml',
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20"/>',
};
const MOODLE_PICTURE =
  'https://learning.monash.edu/pluginfile.php/1/mod_forum/post/1/way.png';

/**
 * Moodle as it is: it answers with a picture's address on its file store.
 * Playwright's own routes never see where a redirect leads, so this asks the
 * browser itself. Returns every address that was asked for.
 */
async function moodleSendsPicturesTo(page: Page, place: string) {
  const asked: string[] = [];
  const session = await page.context().newCDPSession(page);
  session.on('Fetch.requestPaused', ({ requestId, request }) => {
    asked.push(request.url);
    const fromMoodle = request.url === MOODLE_PICTURE;
    void session.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: fromMoodle ? 302 : 200,
      responseHeaders: [
        fromMoodle
          ? { name: 'location', value: place }
          : { name: 'content-type', value: PICTURE.contentType },
      ],
      body: fromMoodle ? '' : btoa(PICTURE.body),
    });
  });
  await session.send('Fetch.enable', {
    patterns: [
      { urlPattern: `${MOODLE_PICTURE}*` },
      { urlPattern: `${new URL(place).origin}/*` },
    ],
  });
  await page.route(MOODLE_PICTURE, (route) => route.continue());
  return asked;
}

/** The one picture of the text is there, not only a place for it. */
const pictureShown = (page: Page) =>
  page.waitForFunction(
    () =>
      document.querySelector<HTMLImageElement>('.text img')?.naturalWidth ===
      30,
    undefined,
    { timeout: 5000 },
  );

/** Each test closes the windows it opened. */
const test = anyTest.extend<{ open: typeof openPage }>({
  // biome-ignore lint/correctness/noEmptyPattern: Vitest reads it
  open: async ({}, use) => {
    const opened: Page[] = [];
    await use(async (...given) => {
      const page = await openPage(...given);
      opened.push(page);
      return page;
    });
    await Promise.all(opened.map((page) => page.context().close()));
  },
});

/** What the next file that is opened turns out to be. */
const becomes = (page: Page, kind: keyof typeof FILES) =>
  page.evaluate((kind) => void Object.assign(window, { becomes: kind }), kind);
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name });
const card = (page: Page) => page.locator('[popover]:popover-open');
/** Leaves the words that stand for everybody, as a cover only repeats some. */
const hideCovers = (page: Page) =>
  page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.cover { display: none !important; }');
    document.adoptedStyleSheets = [sheet];
  });
// Waited for by the page: `expect.poll` fails at random in concurrent tests.
const updated = (page: Page) =>
  page.getByRole('status').filter({ hasText: /^\s*Updated 09:38\s*$/ });
/** The words of what has the focus; without one it is the body, with all. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const { activeElement, body } = document;
    if (!activeElement || activeElement === body) return '(nothing)';
    return activeElement.textContent.trim();
  });

/** Waits for it: a link changes the address first, and the page follows. */
const focusOn = (page: Page, words: string) =>
  page.waitForFunction(
    (words) =>
      document.activeElement !== document.body &&
      document.activeElement?.textContent.includes(words),
    words,
    { timeout: 5000 },
  );

const NAMES = Object.keys({
  ...SCREENS,
  ...UNIT_SCREENS,
  ...NEWS_SCREENS,
  ...TODAY_SCREENS,
  ...SETTINGS_SCREENS,
  ...ONE_SCREENS,
  ...ED_SCREENS,
  ...VIDEO_SCREENS,
  ...SEARCH_SCREENS,
  ...SUPPORT_SCREENS,
}) as ScreenName[];
/** States that Today shares with Deadlines, and shows in its own way. */
const ON_TODAY = [
  'updating',
  'loading',
  'signInFirst',
  'signedOut',
  'cannotRead',
  'otherAccount',
  'untracked',
  'edDates',
  'edListUnread',
  'edDatesOnly',
] as const;
const LOOKS = [
  { now: DAY, language: 'en' },
  { now: NIGHT, language: 'en' },
  { now: DAY, language: 'zh-CN' },
  { now: NIGHT, language: 'zh-CN' },
] as const;

/**
 * What axe finds, on solid panes: it cannot judge text on glass. And every
 * underline: nothing is underlined (owner, 2026-12-29).
 */
async function findings(page: Page) {
  const underlined = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter(
        (e) =>
          e.textContent.trim() &&
          getComputedStyle(e).textDecorationLine.includes('underline'),
      )
      .map(
        (e) =>
          `<${e.localName} class="${e.getAttribute('class') ?? ''}"> in <${e.parentElement?.localName}> ${e.textContent}`,
      ),
  );
  expect(underlined).toEqual([]);
  const session = await page.context().newCDPSession(page);
  const calm = { name: 'prefers-reduced-motion', value: 'reduce' };
  const solid = { name: 'prefers-reduced-transparency', value: 'reduce' };
  await session.send('Emulation.setEmulatedMedia', { features: [calm, solid] });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  await session.send('Emulation.setEmulatedMedia', { features: [calm] });
  return violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target }) => `${id}: ${target.join(' ')}`),
  );
}

/**
 * Text on glass that is too faint: a picture is taken without the text, and
 * each text's colour is held against the least favourable point behind it.
 */
async function faintOnGlass(page: Page) {
  const texts = await page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.body, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (!element || !node.textContent?.trim() || box.width < 2) continue;
      if (element.closest('.unseen, .skip:not(:focus)')) continue;
      // Behind the picture of a video, where nobody sees it.
      if (element.closest('.cover:has(+ img)')) continue;
      // Cut off by the lower edge of the page, where a bar can stand.
      const edge = element.closest('main')?.getBoundingClientRect().bottom;
      if (edge !== undefined && box.bottom > edge) continue;
      const { color, fontSize, fontWeight } = getComputedStyle(element);
      const size = Number.parseFloat(fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700);
      // A name that is cut off ends where its line does, not where it would.
      const line = element.getBoundingClientRect();
      const isCut = getComputedStyle(element).textOverflow === 'ellipsis';
      const { x, y, height } = box;
      const width = isCut ? Math.min(box.right, line.right) - x : box.width;
      const text = node.textContent.trim();
      found.push({ text, color, least: large ? 3 : 4.5, x, y, width, height });
    }
    return found;
  });
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`* {
      color: transparent !important;
      text-decoration-color: transparent !important;
      transition: none !important;
    }`);
    document.adoptedStyleSheets = [sheet];
  });
  const picture = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ texts, picture }) => {
      const bytes = Uint8Array.from(atob(picture), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes]));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const paper = canvas.getContext('2d', { willReadFrequently: true });
      if (!paper) throw new Error('no canvas');
      const light = (rgb: ArrayLike<number>) => {
        const [r = 0, g = 0, b = 0] = [0, 1, 2].map((n) => {
          const part = Number(rgb[n]) / 255;
          return part <= 0.04045
            ? part / 12.92
            : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      paper.drawImage(image, 0, 0);
      const faint: string[] = [];
      for (const { text, color, least, x, y, width, height } of texts) {
        if (y < 0 || y + height > image.height) continue;
        const ink = light((color.match(/[\d.]+/g) ?? []).map(Number));
        const { data } = paper.getImageData(x, y, width, height);
        let worst = 21;
        for (let n = 0; n < data.length; n += 4) {
          const ground = light(data.subarray(n, n + 3));
          const [low, high] = ink < ground ? [ink, ground] : [ground, ink];
          worst = Math.min(worst, (high + 0.05) / (low + 0.05));
        }
        if (worst < least) faint.push(`${text}: ${worst.toFixed(2)}`);
      }
      return { checked: texts.length > 0, faint };
    },
    { texts, picture },
  );
}

/** Opens the folded lists, so that they are read as well. */
const unfold = (page: Page) =>
  page.evaluate(() => {
    for (const fold of document.querySelectorAll('details')) fold.open = true;
  });

const wide = (page: Page) =>
  page.evaluate(() => {
    const over = (e: Element) => e.scrollWidth > e.clientWidth + 1;
    return [
      document.documentElement,
      ...document.querySelectorAll('main'),
    ].some(over);
  });

const IN_WEEK = 'Week 10: Estuaries';
const LESSON = 'Lesson 10: Sampling a shoreline';

describe.concurrent('every state', () => {
  // One test for each look, so that a busy computer has time for all of them.
  const states: [ScreenName, Way][] = [
    ...NAMES.map((name): [ScreenName, Way] => [name, {}]),
    ...ON_TODAY.map((name): [ScreenName, Way] => [name, { at: 'today' }]),
    ['todayFull', { chosen: 'Europe/London' }],
    ['unit', { at: 'unit/moodle:1/announcements' }],
    ['unit', { at: 'unit/moodle:1/deadlines' }],
    ['unit', { at: 'unit/moodle:1/grades' }],
    ['unitOnlyOnEd', { at: 'unit/ed:903/deadlines' }],
    ['unitEdDates', { at: 'unit/ed:903/deadlines' }],
    ...Object.values(TEXTS_AT).map((at): [ScreenName, Way] => ['unit', { at }]),
    ['unit', { at: SLIDES_AT }],
    ...(['videos', 'videosSigningInReading', 'videosEndedFault'] as const).map(
      (name): [ScreenName, Way] => [name, { at: LECTURE_AT }],
    ),
    ['videos', { at: 'unit/moodle:1/video/e' }],
    ['videosInTexts', { at: 'unit/moodle:1/videos' }],
    ...['71', '72', '73', '74'].map((slide): [ScreenName, Way] => [
      'videosInTexts',
      { at: `${FILMS_AT}/${slide}` },
    ]),
    ['videos', { at: 'unit/moodle:1/video/gone' }],
    ...[
      [IN_WEEK, LESSON, 'Where to start'] as const,
      [IN_WEEK, LESSON, 'Field sheet'] as const,
      [IN_WEEK, LESSON, 'Add up the counts'] as const,
      ['Extras', 'Practice test'] as const,
      ['Extras', 'Empty so far'] as const,
    ].map((lesson): [ScreenName, Way] => ['unitLessons', { lesson }]),
    ['unitLessonsFault', { lesson: ['Extras', 'How to measure'] }],
    ...['week', 'salt', 'kayak', 'statistics', 'nothing like it'].map(
      (typed): [ScreenName, Way] => ['search', { typed }],
    ),
    ['searchIndexing', { typed: 'week' }],
    ...['551/51', '551/52', '551/53', '552'].map((at): [ScreenName, Way] => [
      'unitQuiz',
      { at: `unit/moodle:1/lesson/${at}` },
    ]),
    ...['561/61', '561/62', '561/64', '561/65', '562'].map(
      (at): [ScreenName, Way] => [
        'unitTask',
        { at: `unit/moodle:1/lesson/${at}` },
      ],
    ),
  ];
  for (const [name, way] of states)
    for (const look of LOOKS) {
      const night = look.now === NIGHT;
      const where = Object.values(way).join();
      test(`${name} ${where}: readable by ${night ? 'night' : 'day'}, in ${look.language}`, async ({
        open,
      }) => {
        const page = await open(name, { ...look, ...way });
        expect((await page.locator('html').getAttribute('class')) ?? '').toBe(
          night ? 'dark' : '',
        );
        await unfold(page);
        expect(await findings(page)).toEqual([]);
        expect(await wide(page)).toBe(false);
        expect(await faintOnGlass(page)).toEqual({ checked: true, faint: [] });
      });
    }

  for (const now of [DAY, NIGHT])
    for (const [opener, state] of [
      [/Map critique/, 'check'],
      [/^Moodle/, 'check'],
      [/^Ed/, 'check'],
      ['All units', 'check'],
      // With "Mark done".
      [/Choose a field group/, 'untracked'],
    ] as const)
      test(`card ${opener}: readable by ${now === NIGHT ? 'night' : 'day'}`, async ({
        open,
      }) => {
        const page = await open(state, { now });
        await button(page, opener).click();
        expect(await card(page).count()).toBe(1);
        expect(await findings(page)).toEqual([]);
      });

  // As with a page zoomed to 200%.
  for (const width of [1280, 900, 640, 320])
    for (const state of [
      'full',
      'twentyUnits',
      'news',
      'settings',
      'todayFull',
      'todayPartly',
      'todayMaterial',
      'todayManyMaterials',
      'unit',
      'unitCompleted',
      'unitLessons',
      'unitEdLessons',
      'edDates',
      'edDatesOnly',
    ] as const)
      test(`${state}: fits into a window of ${width} px`, async ({ open }) => {
        const page = await open(state, { width, height: 720 });
        expect(await wide(page)).toBe(false);
      });

  for (const width of [900, 320])
    test(`a text page fits into a window of ${width} px`, async ({ open }) => {
      const page = await open('unit', {
        width,
        height: 720,
        at: TEXTS_AT.read,
      });
      expect(await wide(page)).toBe(false);
    });

  for (const width of [900, 320])
    test(`a file fits into a window of ${width} px`, async ({ open }) => {
      const page = await open('unit', { width, height: 720, at: SLIDES_AT });
      await becomes(page, 'other');
      await button(page, 'Open it').click();
      await page.getByText('Estuaries.pptx, 2.5 MB').waitFor();
      expect(await wide(page)).toBe(false);
      await page.reload();
      await button(page, 'Open it').click();
      const shown = await page.locator('.viewer iframe').boundingBox();
      expect(await wide(page)).toBe(false);
      expect(shown?.width).toBeGreaterThan(width === 320 ? 230 : 500);
      expect(shown?.height).toBeGreaterThanOrEqual(420);
    });

  for (const width of [1440, 900, 640, 320])
    test(`the videos and a player fit into a window of ${width} px`, async ({
      open,
    }) => {
      const page = await open('videos', { width, height: 720 });
      expect(await wide(page)).toBe(false);
      await page.getByRole('link', { name: /^Lecture 10/ }).click();
      const shown = await page.locator('.video iframe').boundingBox();
      expect(await wide(page)).toBe(false);
      expect(shown?.width).toBeGreaterThan(width === 320 ? 230 : 500);
      expect(shown?.height).toBeGreaterThanOrEqual(200);
      expect(shown?.height).toBeLessThan(720);
    });

  for (const width of [900, 800, 320])
    test(`a lesson fits into a window of ${width} px, and its list folds in a narrow one`, async ({
      open,
    }) => {
      const page = await open('unitLessons', {
        width,
        height: 720,
        lesson: [IN_WEEK, LESSON, 'Add up the counts'],
      });
      expect(await wide(page)).toBe(false);
      const list = page.locator('.slides ol');
      const fold = page.locator('.slides h2 button');
      expect(await list.isVisible()).toBe(width === 900);
      expect(await fold.isVisible()).toBe(width !== 900);
      if (width === 900) return;
      expect(await fold.innerText()).toContain('Slide 6 of 7');
      await fold.press('Enter');
      expect(await fold.getAttribute('aria-expanded')).toBe('true');
      await list.waitFor();
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
      await list.getByRole('button', { name: 'What to count' }).press('Enter');
      await list.waitFor({ state: 'hidden' });
      await onSlide(page, 'What to count');
      expect(await focused(page)).toBe('What to count');
    });

  for (const width of [1440, 900, 640, 320])
    test(`the grades fit into a window of ${width} px`, async ({ open }) => {
      const page = await open('unit', {
        width,
        height: 720,
        at: 'unit/moodle:1/grades',
      });
      for (const part of await page.locator('button.grade').all())
        if ((await part.getAttribute('aria-expanded')) === 'false')
          await part.press('Enter');
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
    });

  for (const width of [1440, 900, 640, 320])
    test(`the total and the form for percentages fit into a window of ${width} px`, async ({
      open,
    }) => {
      const page = await open('unitGradesWorth', { width, height: 720 });
      expect(await wide(page)).toBe(false);
      await button(page, 'Change percentages').press('Enter');
      await page.locator('.percent input').first().fill('101');
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
    });

  for (const width of [900, 320])
    test(`a quiz fits into a window of ${width} px`, async ({ open }) => {
      const page = await open('unitQuiz', {
        width,
        height: 720,
        at: 'unit/moodle:1/lesson/551/51',
      });
      expect(await wide(page)).toBe(false);
    });

  for (const width of [900, 320])
    test(`the result of a code task fits into a window of ${width} px`, async ({
      open,
    }) => {
      const page = await open('unitTask', {
        width,
        height: 720,
        at: 'unit/moodle:1/lesson/561/61',
      });
      expect(await wide(page)).toBe(false);
    });

  test('"Undo" fits into a narrow window', async ({ open }) => {
    const page = await open('ticked', { width: 320, height: 720 });
    await page.locator('summary', { hasText: '5 done' }).click();
    await button(page, /^Undo/).click({ trial: true });
    expect(await wide(page)).toBe(false);
  });
});

describe.concurrent('what a state says', () => {
  const boxes = (page: Page) => page.locator('main h2').allTextContents();

  test('an empty list claims nothing and shows when it was updated', async ({
    open,
  }) => {
    const page = await open('empty');
    expect(await boxes(page)).toEqual(['This week', 'Next week', 'Later']);
    expect(await page.locator('main').innerText()).toBe(
      'Wednesday 14 October\nThis week\nNext week\nLater',
    );
    await updated(page).waitFor();
  });

  test('with everything handed in there is no next thing to do', async ({
    open,
  }) => {
    const page = await open('handedIn');
    expect((await boxes(page))[0]).toBe('This week');
    expect(
      await page.locator('.moment .word', { hasText: 'Submitted' }).count(),
    ).toBe(2);
  });

  test('before the first read it never looks as if nothing is due', async ({
    open,
  }) => {
    const page = await open('loading');
    expect(await page.locator('[aria-busy=true]').count()).toBe(1);
    expect(await page.getByText('Updating…').count()).toBe(1);
    for (const never of ['neverRead', 'signInFirst', 'storeFailed'] as const) {
      const other = await open(never);
      expect(await other.getByText('This week').count()).toBe(0);
    }
  });

  test.for([
    [
      'signedOut',
      'Sign in to Moodle to update. Showing data from yesterday 21:14.',
    ],
    [
      'cannotRead',
      'Moodle can’t be read right now. Showing data from yesterday 21:14.',
    ],
    ['check', '1 item could not be read:'],
    [
      'edSignedOut',
      'Sign in to Ed to update. Showing data from yesterday 21:14.',
    ],
    [
      'edCannotRead',
      'Ed can’t be read right now. Showing data from yesterday 21:14.',
    ],
    ['edTooMany', 'Ed asked for fewer requests'],
    ['edNotConnected', 'Open Ed once in this browser'],
  ] as const)(
    '%s: the reason stands above the saved deadlines',
    async ([name, words], { open }) => {
      const page = await open(name);
      expect(await page.locator('.banner').innerText()).toContain(words);
      expect(await page.getByText('Weekly quiz 10').count()).toBeGreaterThan(0);
    },
  );

  test('Ed has its own state beside Moodle’s, and leads to its own page', async ({
    open,
  }) => {
    const page = await open('edSignedOut');
    const state = (name: string) =>
      button(page, new RegExp(`^${name}`)).getAttribute('title');
    expect(await state('Moodle')).toBe('Moodle: Signed in');
    expect(await state('Ed')).toBe('Ed: Signed out');
    await button(page, /^Ed/).click();
    expect(await card(page).innerText()).toContain('Updated yesterday 21:14');
    for (const place of [card(page), page.locator('.banner')])
      expect(await place.getByRole('link').getAttribute('href')).toBe(
        'https://edstem.org/au/',
      );
  });

  test('coming back from signing in updates without a press (P-28)', async ({
    open,
  }) => {
    const page = await open('signedOut');
    const turn = (hidden: boolean) =>
      page.evaluate((away) => {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          value: away,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    expect(await page.evaluate('window.sent')).toEqual(['opened']);
    await turn(true);
    expect(await page.evaluate('window.sent')).toEqual(['opened']);
    await turn(false);
    // Another word than on opening: for this one no tab opens (D-09).
    expect(await page.evaluate('window.sent')).toEqual(['opened', 'lookedAt']);
  });

  test('signed out of both: one line for each', async ({ open }) => {
    const page = await open('bothSignedOut');
    const lines = await page.locator('.banner > span').allInnerTexts();
    expect(lines.map((line) => line.slice(0, 18))).toEqual([
      'Sign in to Moodle ',
      'Sign in to Ed to u',
    ]);
  });

  test('another account on Ed hides everything and says where', async ({
    open,
  }) => {
    const page = await open('edOtherAccount');
    expect(await page.locator('[data-due]').count()).toBe(0);
    expect(await page.locator('main h2').innerText()).toBe(
      'You are signed in to Ed with a different account',
    );
  });

  test('two dates that disagree, or none, are not hidden', async ({ open }) => {
    const page = await open('check');
    const box = page.locator('.trouble');
    expect(await box.innerText()).toContain('Fri 16 23:55 or Mon 19 23:55');
    expect(await box.innerText()).toContain('Date could not be read');
  });

  test('another account sees nothing of what is saved', async ({ open }) => {
    const page = await open('otherAccount');
    expect(await page.locator('[data-due]').count()).toBe(0);
    expect(await page.locator('main h2').innerText()).toContain(
      'different account',
    );
  });

  test('a page that is no unit can be chosen in the filter', async ({
    open,
  }) => {
    const page = await open('notAUnit');
    await button(page, 'All units').click();
    await button(page, /^Library skills/).click();
    expect(await page.locator('[data-due]').count()).toBe(1);
    expect(await focused(page)).toBe('Library skills');
  });

  test('without a network nothing leads to Moodle and nothing syncs', async ({
    open,
  }) => {
    const page = await open('usual');
    await page.context().setOffline(true);
    await page.getByText('Offline — updated 09:38').waitFor();
    expect(await page.locator('main a').count()).toBe(0);
    // It says that it is switched off, so the press has to be forced.
    await button(page, 'Sync now').click({ force: true });
    await button(page, /Lab notebook 3/).click();
    expect(await card(page).innerText()).toContain('Needs a connection');
    expect(await page.evaluate('window.sent')).not.toContain('syncNow');
  });

  test('a fault in Unidock is told, and can be tried again', async ({
    open,
  }) => {
    const page = await open('fault');
    await button(page, 'Sync now').click();
    await page.getByText('because of a fault in Unidock').waitFor();
    expect(await button(page, 'Try again').count()).toBe(1);
  });

  test('on a computer in another zone both clocks are shown', async ({
    open,
  }) => {
    const page = await open('usual', { zone: 'Asia/Kuala_Lumpur' });
    expect(await page.locator('.banner').innerText()).toContain(
      'Times here are Melbourne time, the same as Moodle. This computer is on Malaysia time.',
    );
    await button(page, /Draft: one chart/).click();
    const words = await card(page).innerText();
    expect(words).toContain('Tomorrow, Thu 15 Oct, 17:00 (Melbourne time)');
    expect(words).toContain('Malaysia time: Thu 15 Oct, 14:00');
  });
});

describe.concurrent('the time zone', () => {
  const MALAYSIA = 'Asia/Kuala_Lumpur';
  const ABROAD = { zone: MALAYSIA };
  const quiz = (page: Page) => button(page, /Weekly quiz 10/).innerText();

  test('one press on the notice, and all times are those of the computer', async ({
    open,
  }) => {
    const page = await open('usual', ABROAD);
    expect(await quiz(page)).toContain('23:55 (Melbourne time)');
    await button(page, 'Use Malaysia time').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.banner'));
    expect(await quiz(page)).toContain('20:55 (Malaysia time)');
    expect(await focused(page)).toBe('Wednesday 14 October');
    expect(await page.getByText('Times are now in Malaysia time').count()).toBe(
      1,
    );
    // Moodle has another clock still, so it stands in the opened deadline.
    await button(page, /Draft: one chart/).click();
    const words = await card(page).innerText();
    expect(words).toContain('Tomorrow, Thu 15 Oct, 14:00 (Malaysia time)');
    expect(words).toContain('Melbourne time: Thu 15 Oct, 17:00');
  });

  test('"Keep" holds on every page until the computer is in another zone', async ({
    open,
  }) => {
    const page = await open('usual', ABROAD);
    await button(page, 'Keep Melbourne time').click();
    await page.waitForFunction(() => !document.querySelector('.banner'));
    expect(await quiz(page)).toContain('23:55 (Melbourne time)');
    await page.getByRole('link', { name: 'Announcements' }).click();
    await page.locator('h1', { hasText: 'Announcements' }).waitFor();
    expect(await page.locator('.banner').count()).toBe(0);
    // Home, and on the next journey it is asked again.
    for (const zone of ['Australia/Melbourne', MALAYSIA])
      await page.evaluate((zone) => {
        const { travel } = window as unknown as { travel(to: string): void };
        travel(zone);
        return new Promise((done) => setTimeout(done, 100));
      }, zone);
    await button(page, 'Keep Melbourne time').waitFor({ timeout: 5000 });
  });

  test('back home with the old choice, one press brings Moodle’s time back', async ({
    open,
  }) => {
    const page = await open('usual', { chosen: MALAYSIA });
    expect(await page.locator('.banner').innerText()).toContain(
      'Times here are still Malaysia time. Moodle and this computer are on Melbourne time.',
    );
    expect(await quiz(page)).toContain('20:55 (Malaysia time)');
    await button(page, 'Use Melbourne time').click();
    await page.waitForFunction(() => !document.querySelector('.banner'));
    expect(await quiz(page)).toMatch(/23:55(?! \()/);
    await page.getByRole('link', { name: 'Settings' }).click();
    expect(await page.getByLabel(/^Same as Moodle/).isChecked()).toBe(true);
  });

  test('a deadline early in the day stands on the day before elsewhere', async ({
    open,
  }) => {
    // Now it is Tuesday evening in London.
    const page = await open('usual', { chosen: 'Europe/London' });
    expect(await page.locator('h1').innerText()).toBe('Tuesday 13 October');
    await button(page, /Problem set 5/).click();
    const words = await card(page).innerText();
    expect(words).toContain('Sun 18 Oct, 13:55 (United Kingdom time)');
    expect(words).toContain('Melbourne time: Sun 18 Oct, 23:55');
  });

  test('a choice that could not be saved changes nothing, and it is said', async ({
    open,
  }) => {
    const page = await open('fault', ABROAD);
    await button(page, 'Use Malaysia time').click();
    await page.getByText('Your choice could not be saved.').waitFor();
    expect(await quiz(page)).toContain('23:55 (Melbourne time)');
  });

  test('Settings says which zone is shown, with an example, and has no notice', async ({
    open,
  }) => {
    const page = await open('settings', ABROAD);
    expect(await page.locator('.banner').count()).toBe(0);
    const words = await page.locator('main').innerText();
    expect(words).toContain('Melbourne time, read from your Moodle account');
    expect(words).toContain('This computer is on Malaysia time');
    expect(words).toContain('not when work is due.');
    expect(words).toContain(
      'A deadline at 23:55 Melbourne time is 20:55 Malaysia time.',
    );
    const home = await open('settings');
    expect(await home.locator('main').innerText()).not.toContain('23:55');
  });

  test('a place is chosen by keyboard, and chosen back', async ({ open }) => {
    const page = await open('settings');
    await page.getByLabel(/^Same as Moodle/).focus();
    await page.keyboard.press('ArrowDown');
    const place = page.getByRole('combobox', { name: 'Place' });
    await place.waitFor();
    expect(await place.inputValue()).toBe(MALAYSIA);
    expect(await place.locator('option').allInnerTexts()).toEqual([
      'Melbourne time',
      'Malaysia time',
      'Jakarta time',
      'Singapore time',
      'China time',
      'India time',
      'Perth time',
      'United Kingdom time',
    ]);
    await place.selectOption('Asia/Kolkata');
    await page
      .getByText('A deadline at 23:55 Melbourne time is 18:25 India time.')
      .waitFor();
    await page.getByLabel(/^Choose a place/).focus();
    await page.keyboard.press('ArrowUp');
    await place.waitFor({ state: 'detached' });
    expect(await page.getByLabel(/^Same as Moodle/).isChecked()).toBe(true);
  });

  test('the computer’s own zone joins the places, but not twice', async ({
    open,
  }) => {
    const names = async (zone: string) => {
      const page = await open('settings', { zone, chosen: zone });
      const place = page.getByRole('combobox', { name: 'Place' });
      const chosen = await place.evaluate(
        (e: HTMLSelectElement) => e.selectedOptions[0]?.textContent,
      );
      return [await place.locator('option').count(), chosen];
    };
    expect(await names('Asia/Tokyo')).toEqual([9, 'Japan time']);
    // The old name that browsers still give to Kolkata's.
    expect(await names('Asia/Calcutta')).toEqual([8, 'India time']);
  });

  test('a time on the next day is said to be', async ({ open }) => {
    const page = await open('settings', { chosen: 'Pacific/Auckland' });
    expect(await page.locator('main').innerText()).toContain(
      'A deadline at 23:55 Melbourne time is 01:55 New Zealand time on the next day.',
    );
  });

  test('in Chinese the zones have Chinese names, which the browser lacks', async ({
    open,
  }) => {
    const way = { language: 'zh-CN', zone: MALAYSIA } as const;
    const page = await open('settings', way);
    expect(await page.locator('main').innerText()).toContain(
      '这只改变时间的显示方式，不会改变截止时间。墨尔本时间 23:55 截止，就是马来西亚时间 20:55。',
    );
    // One that has no name here either stands apart from the Chinese.
    const urumqi = await open('usual', { ...way, zone: 'Asia/Urumqi' });
    expect(await button(urumqi, '保持墨尔本时间').count()).toBe(1);
    expect(await button(urumqi, '改用Urumqi 时间').count()).toBe(1);
  });

  test('this week and the days of announcements are those of the place', async ({
    open,
  }) => {
    // In New Zealand the end of Sunday in Melbourne is Monday.
    const chosen = 'Pacific/Auckland';
    const week = (page: Page) =>
      page
        .locator('section', {
          has: page.locator('h2', { hasText: 'This week' }),
        })
        .innerText();
    expect(await week(await open('usual'))).toContain('Problem set 5');
    const there = await week(await open('usual', { chosen }));
    expect(there).toContain('Draft: one chart');
    expect(there).not.toContain('Problem set 5');
    const days = async (chosen: string) =>
      (await open('news', { chosen })).locator('.notices h3').allInnerTexts();
    const before = ['October 2026', 'November 2025'];
    expect(await days('')).toEqual([
      'Today',
      'Yesterday',
      'Monday 12 October',
      ...before,
    ]);
    expect(await days('Europe/London')).toEqual([
      'Today',
      'Last week',
      ...before,
    ]);
  });

  for (const { now, language } of LOOKS) {
    const look = `${now === NIGHT ? 'night' : 'day'}, in ${language}`;
    for (const state of ['usual', 'settings'] as const)
      test(`${state}, abroad with another place chosen: readable by ${look}`, async ({
        open,
      }) => {
        const page = await open(state, {
          now,
          language,
          zone: MALAYSIA,
          chosen: 'Europe/London',
        });
        await unfold(page);
        expect(await findings(page)).toEqual([]);
        expect(await wide(page)).toBe(false);
        expect(await faintOnGlass(page)).toEqual({ checked: true, faint: [] });
      });
  }
  for (const width of [900, 640, 320])
    for (const state of ['usual', 'settings'] as const)
      test(`${state}, abroad: fits into a window of ${width} px`, async ({
        open,
      }) => {
        const chosen = 'Europe/London';
        for (const language of ['en', 'zh-CN'] as const) {
          const page = await open(state, {
            width,
            height: 720,
            language,
            zone: MALAYSIA,
            chosen,
          });
          expect(await wide(page)).toBe(false);
        }
      });
});

describe.concurrent('by keyboard', () => {
  test('every control is reached, once, with a visible ring', async ({
    open,
  }) => {
    for (const state of ['full', 'news', 'todayFull'] as const) {
      const page = await open(state);
      const controls = await page.evaluate(
        () =>
          [
            ...document.querySelectorAll(
              'button, a[href], summary, [tabindex="0"]',
            ),
          ].filter((e) => e.checkVisibility({ contentVisibilityAuto: true }))
            .length,
      );
      const seen = new Set<string>();
      for (let n = 0; n < controls; n += 1) {
        await page.keyboard.press('Tab');
        const ring = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement;
          const all = [...document.querySelectorAll('*')];
          return `${all.indexOf(e)} ${getComputedStyle(e).outlineWidth} ${getComputedStyle(e).outlineStyle}`;
        });
        expect(ring).toMatch(/ 3px solid$/);
        seen.add(ring);
      }
      expect(seen.size).toBe(controls);
    }
  });

  test('a card opens, closes with Escape and gives the focus back', async ({
    open,
  }) => {
    const page = await open('usual');
    const row = button(page, /Lab notebook 3/);
    await row.focus();
    await page.keyboard.press('Enter');
    expect(await card(page).innerText()).toContain(
      'Overdue, was due Tue 13 Oct, 23:55',
    );
    await page.keyboard.press('Tab');
    expect(await focused(page)).toContain('Open on Moodle');
    await page.keyboard.press('Escape');
    expect(await card(page).count()).toBe(0);
    expect(await focused(page)).toContain('Lab notebook 3');
  });

  test('a card closes when the keyboard moves on', async ({ open }) => {
    const page = await open('usual');
    await button(page, /Lab notebook 3/).focus();
    await page.keyboard.press('Enter');
    for (let n = 0; n < 3; n += 1) await page.keyboard.press('Tab');
    expect(await card(page).count()).toBe(0);
    expect(await focused(page)).toContain('Draft: one chart');
  });

  test('"Show more" goes on with the first new row', async ({ open }) => {
    const page = await open('full');
    await page.locator('.boxes > section:last-child .more').press('Enter');
    expect(await focused(page)).toContain('Map quiz 2');
  });

  test('past work with a mark is under done and says why', async ({ open }) => {
    const page = await open('untracked');
    const overdue = await page.locator('.trouble').innerText();
    expect(overdue).toContain('Rivers package');
    expect(overdue).not.toContain('Tides package');
    // Still to come, so its mark does not hide it.
    expect(await button(page, /Lakes package/).count()).toBe(1);
    await page.locator('summary', { hasText: '5 done' }).press('Enter');
    const done = page.locator('details', { hasText: '5 done' });
    expect(await done.innerText()).toMatch(
      /Tides package.*Has a mark on Moodle/s,
    );
  });

  test.for([
    ['untracked', 'Choose a field group'],
    ['untracked', 'Field trip survey'],
    ['untrackedQuiz', 'Reflection quiz'],
  ] as const)(
    '"Mark done" leads to "Undo" in the done list, and that back: %s, %s',
    async ([state, name], { open }) => {
      const page = await open(state);
      const overdue = page.locator('.trouble');
      await overdue.locator('button', { hasText: name }).first().press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe('Mark done');
      await page.keyboard.press('Enter');
      const row = page.locator('details[open] li', { hasText: name });
      await row.getByText('Marked done in Unidock').waitFor();
      expect(await focused(page)).toContain(`Undo ${name}`);
      expect(await overdue.innerText()).not.toContain(name);
      expect(await page.getByText(`${name} is now done`).count()).toBe(1);

      await page.keyboard.press('Enter');
      await overdue.locator('b', { hasText: name }).waitFor();
      expect(await focused(page)).toContain(name);
      expect(await row.count()).toBe(0);
    },
  );

  test.for([
    ['untracked', /Lab notebook 3/],
    ['untracked', /Weekly quiz 10/],
    ['untracked', /Rivers package/],
    ['untrackedQuiz', /Reflection quiz to come/],
  ] as const)(
    'no "Mark done" where Moodle can say it, or before the deadline: %s, %s',
    async ([state, name], { open }) => {
      const page = await open(state);
      await button(page, name).click();
      expect(await card(page).innerText()).toContain('Close');
      expect(await card(page).innerText()).not.toContain('Mark done');
    },
  );

  test('a press that could not be saved leaves it open, and it is said', async ({
    open,
  }) => {
    const page = await open('fault');
    await button(page, /Choose a field group/).click();
    await button(page, 'Mark done').click();
    await page.getByText('Choose a field group could not be saved').waitFor();
    expect(await page.locator('.trouble').innerText()).toContain(
      'Choose a field group',
    );
  });

  test('the done list opens and links to Moodle', async ({ open }) => {
    const page = await open('usual');
    await page.locator('summary', { hasText: '4 done' }).press('Enter');
    const link = page.getByRole('link', { name: /Weekly quiz 9/ });
    expect(await link.getAttribute('href')).toBe(
      'https://learning.monash.edu/mod/quiz/view.php?id=9',
    );
  });
});

// The rows are shared out, so that a busy computer has time for all of them.
test.concurrent.for([0, 1, 2, 3])(
  'a card never leaves the window, rows %i of 4',
  async (part, { open }) => {
    for (const state of ['full', 'todayFull'] as const) {
      const page = await open(state, { width: 1280, height: 720 });
      const rows = await page.locator('[data-due], .today .notice').all();
      expect(rows.length).toBeGreaterThan(3);
      for (const row of rows.filter((_, n) => n % 4 === part)) {
        await row.click();
        const box = await card(page).boundingBox();
        expect(box).not.toBeNull();
        if (!box) continue;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(1280);
        expect(box.y + box.height).toBeLessThanOrEqual(720);
        await page.keyboard.press('Escape');
      }
    }
  },
);

test.concurrent('the piece that is pressed shrinks, unless motion is reduced', async ({
  open,
}) => {
  for (const calm of [false, true]) {
    const page = await open('usual', { calm });
    const row = button(page, /Lab notebook 3/);
    await row.hover();
    await page.mouse.down();
    // It lasts 280 ms, and longer when many windows are open.
    await page.waitForTimeout(350);
    await page.waitForFunction(
      ([e, scale]) =>
        getComputedStyle(e.parentElement as Element).scale === scale,
      [
        (await row.elementHandle()) as ElementHandle<Element>,
        calm ? 'none' : '0.97',
      ] as const,
      { timeout: 5000 },
    );
    await page.mouse.up();
  }
});

describe.concurrent('Today', () => {
  const due = (page: Page) => page.locator('.due');
  const rowsOf = (page: Page) => page.locator('.dues .moment');
  const overdue = (page: Page) => page.locator('.overdue');
  const names = async (page: Page) =>
    (await rowsOf(page).locator('b').allInnerTexts()).map((name) => name);

  test('it is the first page, in the menu and when Unidock opens', async ({
    open,
  }) => {
    const page = await open('today');
    expect(await page.locator('nav a').first().innerText()).toBe('Today');
    // As the icon opens it: without the name of a page.
    await page.goto(page.url().replace(/#.*/, ''));
    await due(page).waitFor();
    expect(await page.title()).toBe('Today · Unidock');
    expect(await page.locator('h1').innerText()).toBe('Wednesday 14 October');
    expect(await page.locator('nav [aria-current]').innerText()).toBe('Today');
    await page.getByRole('link', { name: 'Deadlines' }).press('Enter');
    await page.getByText('Next week').waitFor();
    await page.getByRole('link', { name: 'Today' }).press('Enter');
    await due(page).waitFor();
    expect(await focused(page)).toBe('Wednesday 14 October');
  });

  test('overdue in its own box, then to check, "Now" and seven days, all forward in time (P-29)', async ({
    open,
  }) => {
    const page = await open('todayFull');
    expect(await due(page).locator('.heading').innerText()).toMatch(
      /^Due in the next 7 days\s+8 coming, 1 to check$/,
    );
    expect(await names(page)).toEqual([
      'Old checkpoint 6',
      'Old checkpoint 7',
      'Checkpoint 4: rainfall model',
      'Lab notebook 3',
      'Map critique',
      'Pre-lab quiz: soil texture',
      'Weekly quiz 10',
      'Draft: one chart, one paragraph',
      'Group project part 2: method, data dictionary and a two-page reflection on how the team divided the work',
      'Field report 2',
      'Reading quiz 8',
      'Problem set 5',
      'Peer feedback on two drafts',
    ]);
    expect(await overdue(page).locator('.heading').innerText()).toMatch(
      /^Overdue\s+9$/,
    );
    expect(await due(page).locator('.moment').first().innerText()).toContain(
      'Check the date on Moodle: Fri 16 23:55 or Mon 19 23:55',
    );
    const labels = due(page).locator('.day:not(.unseen), .now > b');
    expect(await labels.allInnerTexts()).toEqual([
      'No date',
      'Now',
      'Today',
      'Tomorrow',
      'Fri 16',
      'Sun 18',
      'Mon 19',
    ]);
    const old = rowsOf(page).filter({ hasText: 'Old checkpoint 7' });
    expect(await old.innerText()).toMatch(/^20 Aug\s+16:00/);
    // The earlier ones come on request, above the latest four.
    const more = overdue(page).getByRole('button', { name: 'Show 5 more' });
    await more.press('Enter');
    expect(await focused(page)).toContain('Old checkpoint 1');
    expect((await names(page)).slice(0, 10)).toEqual([
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => `Old checkpoint ${n}`),
      'Checkpoint 4: rainfall model',
      'Lab notebook 3',
      'Map critique',
    ]);
  });

  test('both pages have overdue work in the same order', async ({ open }) => {
    const order = async (at: 'today' | 'deadlines', box: string) => {
      const page = await open('full', { at });
      const rows = page.locator(`${box} [data-due]`);
      return rows.evaluateAll((all) => all.map(({ id }) => id));
    };
    const onToday = await order('today', '.overdue');
    expect(onToday).toHaveLength(4);
    const onDeadlines = await order('deadlines', '.trouble');
    expect(onDeadlines.slice(0, 4)).toEqual(onToday);
  });

  test('it shows of these days what Deadlines shows', async ({ open }) => {
    const ids = async (at: 'today' | 'deadlines') => {
      const page = await open('full', { at });
      const boxes =
        at === 'today' ? '.today' : '.hero-row, .boxes > :not(:last-child)';
      return page
        .locator(boxes)
        .locator('[data-due]')
        .evaluateAll((rows) => rows.map(({ id }) => id));
    };
    const onDeadlines = await ids('deadlines');
    const onToday = await ids('today');
    expect(onToday.length).toBe(13);
    for (const id of onToday) expect(onDeadlines).toContain(id);
  });

  test('handed-in work keeps its tick, a completed unit is gone', async ({
    open,
  }) => {
    const page = await open('today');
    const row = rowsOf(page).filter({ hasText: 'Problem set 5' });
    expect(await row.innerText()).toContain('Submitted');
    expect(await row.locator('.icon.handedIn').count()).toBe(1);
    const other = await open('completedUnit', { at: 'today' });
    expect(await names(other)).toEqual(['Draft: one chart, one paragraph']);
  });

  test('a page that is no unit, and a date that is missing, stand there', async ({
    open,
  }) => {
    const page = await open('todayPartly');
    const words = await due(page).innerText();
    expect(words).toMatch(/Library skills quiz.*Library skills/s);
    expect(words).toMatch(
      /Field sketch upload\s+Assignment\s+Check the date on Moodle\. Date could not be read\./,
    );
  });

  test('the unread ones of Announcements, and the rest on request', async ({
    open,
  }) => {
    const page = await open('todayFull');
    const news = page.locator('.today section', { hasText: 'Unread ann' });
    const titles = () => news.locator('.notice b').allInnerTexts();
    expect(await news.locator('.heading').innerText()).toMatch(
      /^Unread announcements\s+14$/,
    );
    expect((await titles()).slice(0, 2)).toEqual([
      'Boats leave an hour early',
      'Lab room changed',
    ]);
    expect((await titles()).length).toBe(9);
    await news.getByRole('button', { name: 'Show 5 more' }).press('Enter');
    expect((await titles()).length).toBe(14);
    expect(await focused(page)).toContain('Week 10 note 8');
    expect(await news.innerText()).not.toContain('Guest lecture');
  });

  test('an announcement opens beside its row, fetches only then, and stays unread', async ({
    open,
  }) => {
    const page = await open('today');
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    expect(await page.locator('.text').count()).toBe(0);
    await button(page, /Boats leave an hour early/).focus();
    const picture = page.waitForRequest((request) =>
      request.url().startsWith(ED_FILES),
    );
    await page.keyboard.press('Enter');
    const words = await card(page).innerText();
    expect(words).toContain('Announcement, ABC1001 Coastal Biology');
    expect(words).toContain('Posted Today, Wed 14 Oct, 08:15. Unread');
    expect(words).toContain('Bring boots, a hat and lunch.');
    await picture;
    for (const url of asked) expect(url).toMatch(ED_FILES);
    expect(
      await card(page)
        .getByRole('link', { name: 'Open on Ed' })
        .getAttribute('href'),
    ).toBe('https://edstem.org/au/courses/901/discussion/1');
    expect(await findings(page)).toEqual([]);
    // The long text is reached and scrolled by keyboard.
    await page.keyboard.press('Tab');
    await page.keyboard.press('End');
    await page.waitForFunction(
      () => document.querySelector('.words')?.scrollTop,
    );
    await page.keyboard.press('Escape');
    expect(await focused(page)).toContain('Boats leave an hour early');
    await page.locator('.text').waitFor({ state: 'detached' });
    expect(await page.evaluate('window.sent')).toEqual(['opened']);
    expect(await button(page, /Boats leave an hour early/).count()).toBe(1);
  });

  test('hostile text in a card runs nothing and covers nothing', async ({
    open,
  }) => {
    const page = await open('newsHostile', { at: 'today' });
    await button(page, /<img src=x>/).click();
    expect(await card(page).innerText()).toContain('Last words');
    await page.waitForTimeout(300);
    expect(await page.evaluate('window.hacked')).toBeUndefined();
    expect(
      await card(page)
        .locator('script, iframe, form, [style], [onclick]')
        .count(),
    ).toBe(0);
  });

  test('"Mark done" takes the row away, and "Undo" is in Deadlines', async ({
    open,
  }) => {
    const page = await open('untracked', { at: 'today' });
    await button(page, /Choose a field group/).press('Enter');
    await button(page, 'Mark done').press('Enter');
    await rowsOf(page)
      .filter({ hasText: 'Choose a field group' })
      .waitFor({ state: 'detached' });
    expect(await page.getByText('is now done').count()).toBe(1);
    expect(await focused(page)).toBe('Wednesday 14 October');
    expect(await button(page, /^Undo/).count()).toBe(0);
    await page.getByRole('link', { name: 'Deadlines' }).click();
    await page.locator('summary', { hasText: 'done' }).click();
    expect(await button(page, 'Undo Choose a field group').count()).toBe(1);
  });

  test('a mark that could not be saved leaves the row, and it is said', async ({
    open,
  }) => {
    const page = await open('fault', { at: 'today' });
    await button(page, /Choose a field group/).click();
    await button(page, 'Mark done').click();
    await page.getByText('Choose a field group could not be saved').waitFor();
    expect(await names(page)).toContain('Choose a field group');
  });

  test('empty, it has its headings and the time, and no sentence', async ({
    open,
  }) => {
    const page = await open('todayEmpty');
    expect(await page.locator('main').innerText()).toBe(
      'Wednesday 14 October\nDue in the next 7 days\nUnread announcements\nNew grades\nMaterials to do',
    );
    await updated(page).waitFor();
  });

  test('what was not read is never shown as nothing there', async ({
    open,
  }) => {
    const words = async (name: ScreenName) =>
      (await open(name, { at: 'today' })).locator('main').innerText();
    for (const [state, busy] of [
      // One for each of the four lists (S-03).
      ['loading', 4],
      ['todayMoodleLoading', 3],
    ] as const) {
      const page = await open(state, { at: 'today' });
      expect(await page.locator('main [aria-busy=true]').count()).toBe(busy);
    }
    for (const never of ['neverRead', 'signInFirst', 'storeFailed'] as const) {
      const page = await open(never, { at: 'today' });
      expect(await page.getByText('Due in the next 7 days').count()).toBe(0);
      // Ed may still be on its way, and is shown as that.
      const still = page.locator('.today section:not([aria-busy=true])');
      expect(await still.count()).toBe(0);
    }
    expect(await words('otherAccount')).not.toMatch(
      /Due in|Unread ann|quiz|Materials/,
    );
    expect(await words('todayNewsNotRead')).toMatch(
      /Unread announcements\s+Not read yet\s+New grades\s+Not read yet\s+Materials to do\s+Not read yet/,
    );
    expect(await words('todayEdLoading')).toContain('Ed is still loading.');
    expect(await words('todayMoodleLoading')).toContain(
      'Moodle is still loading.',
    );
    const partly = await words('todayPartly');
    expect(partly).toContain('1 item could not be read:');
    expect(partly).toContain('The announcements of 1 unit could not be read:');
    expect(partly).not.toContain('Moodle announcements can’t');
    expect(partly).toContain('Not read yet: ABC1004');
    expect(partly).toContain('Only on Moodle: ABC1005 Unit news');
  });

  test.for([
    ['signedOut', 'Sign in to Moodle to update. Showing data from yesterday'],
    ['cannotRead', 'Moodle can’t be read right now. Showing data from'],
    ['edSignedOut', 'Sign in to Ed to update.'],
  ] as const)(
    '%s: the reason stands above what is saved',
    async ([name, words], { open }) => {
      const page = await open(name, { at: 'today' });
      expect(await page.locator('.banner').innerText()).toContain(words);
      expect(await names(page)).toContain('Weekly quiz 10');
    },
  );

  test('offline: it is said, and only the links are gone', async ({ open }) => {
    const page = await open('todayPartly');
    await page.context().setOffline(true);
    await page.getByText('Offline — updated 09:38').waitFor();
    expect(await page.locator('main a').count()).toBe(0);
    await button(page, /Lab room changed/).click();
    expect(await card(page).innerText()).toContain('Room 5, not 4.');
    expect(await card(page).innerText()).toContain('Needs a connection');
  });

  test('in another zone every time says its own, and one press follows it', async ({
    open,
  }) => {
    const page = await open('today', { zone: 'Asia/Kuala_Lumpur' });
    const clocks = () => due(page).locator('.clock').allInnerTexts();
    for (const time of await clocks()) expect(time).toContain('Melbourne time');
    await button(page, 'Use Malaysia time').click();
    await page.waitForFunction(() => !document.querySelector('.banner'));
    for (const time of await clocks()) expect(time).toContain('Malaysia time');
    await button(page, /Draft: one chart/).click();
    expect(await card(page).innerText()).toContain(
      'Melbourne time: Thu 15 Oct, 17:00',
    );
  });

  const list = (page: Page) =>
    page.locator('.today section', { hasText: 'Materials to do' });
  /** The name, the unit and the week of each row. */
  const material = async (page: Page) =>
    (await list(page).locator('li .notice').allInnerTexts()).map((words) =>
      words.replace(/\s*\n\s*/g, ' | '),
    );
  const toDo = (page: Page, name: string) =>
    list(page).locator('li', { hasText: name });

  test('the material to do stands there, four first, the current week before all else (P-30)', async ({
    open,
  }) => {
    const page = await open('todayMaterial');
    expect(await list(page).locator('.heading').innerText()).toMatch(
      /^Materials to do\s+16$/,
    );
    const WEEK = 'ABC1001, Week 10: Estuaries';
    const first = [
      `Slides 10 | File | ${WEEK}`,
      `Field photos | Folder | ${WEEK}`,
      `Tide table | Link | ${WEEK}`,
      `Learning Capture | Tool | ${WEEK}`,
    ];
    const plain = async () =>
      (await material(page)).map((row) =>
        row.replace(' | (opens in a new tab)', ''),
      );
    expect(await plain()).toEqual(first);
    await list(page)
      .getByRole('button', { name: 'Show 12 more' })
      .press('Enter');
    expect(await focused(page)).toMatch(/^Practice package/);
    expect(await plain()).toEqual([
      ...first,
      `Practice package | Activity | ${WEEK}`,
      `A_file_with_a_name_that_is_so_long_that_it_never_ends_and_has_no_space_in_it_at_all.docx | File | ${WEEK}`,
      `Safety on the mudflats | Page | ${WEEK}`,
      `Boat list | Page | ${WEEK}`,
      `Lesson 10: Sampling a shoreline | Ed lesson | ${WEEK}`,
      'A map of samples | Link | ABC1002, No title',
      'What is a sample? | Page | ABC1002, Week 1',
      'Announcements | Forum | ABC1001, Start here',
      'Handout 3 | File | ABC1002, Week 3',
      'Practice test | Ed lesson | ABC1001, Extras',
      'How to measure | Ed lesson | ABC1001, Extras',
      'Empty so far | Ed lesson | ABC1001, Extras',
    ]);
    // Only what no site keeps track of has a button.
    const free = await list(page)
      .getByRole('button', { name: /^Mark done/ })
      .allInnerTexts();
    expect(free.map((words) => words.replace(/\s+/g, ' '))).toEqual([
      'Mark done Field photos',
      'Mark done Tide table',
      'Mark done Learning Capture',
      'Mark done Practice package',
      expect.stringContaining('A_file_with'),
      'Mark done Boat list',
      // Nor does Ed of a lesson that has no date (P-32).
      'Mark done Lesson 10: Sampling a shoreline',
      'Mark done A map of samples',
      'Mark done What is a sample?',
      'Mark done Announcements',
      'Mark done Practice test',
      'Mark done How to measure',
      'Mark done Empty so far',
    ]);
  });

  test('"Mark done" keeps the row in its place with "Undo", by keyboard, until the next one', async ({
    open,
  }) => {
    const page = await open('todayMaterial');
    const count = () => list(page).locator('.heading span').innerText();
    await button(page, 'Mark done Tide table').press('Enter');
    await toDo(page, 'Marked done in Unidock').waitFor();
    expect(await focused(page)).toBe('Undo Tide table');
    expect(await count()).toBe('15');
    expect((await material(page))[2]).toContain('Tide table');
    expect(await page.getByText('Tide table is now done').count()).toBe(1);
    expect(await findings(page)).toEqual([]);

    await page.keyboard.press('Enter');
    await page.getByText('Tide table is not done any more').waitFor();
    expect(await focused(page)).toBe('Mark done Tide table');
    expect(await count()).toBe('16');

    await page.keyboard.press('Enter');
    await toDo(page, 'Marked done in Unidock').waitFor();
    await button(page, 'Mark done Field photos').press('Enter');
    await button(page, 'Undo Field photos').waitFor();
    expect(await toDo(page, 'Tide table').count()).toBe(0);
    expect(await count()).toBe('14');
    expect(await page.evaluate('window.sent')).toEqual([
      'opened',
      ...Array(4).fill('markDone'),
    ]);

    // Later too it can be taken back, in the page of its unit.
    await page
      .getByRole('link', { name: /^ABC1001/ })
      .first()
      .click();
    const row = page.locator('.week-items li', { hasText: 'Tide table' });
    expect(await row.innerText()).toMatch(/Link, Marked done in Unidock/);
    await row.getByRole('button', { name: 'Undo Tide table' }).press('Enter');
    await row.getByRole('button', { name: 'Mark done Tide table' }).waitFor();
    expect(await focused(page)).toBe('Mark done Tide table');
    await page.getByRole('link', { name: 'Today' }).click();
    await toDo(page, 'Tide table').waitFor();
    expect(await toDo(page, 'Field photos').count()).toBe(0);
  });

  test('a mark on material that could not be saved leaves the row, and it is said', async ({
    open,
  }) => {
    const page = await open('todayMaterialFault');
    await button(page, 'Mark done Tide table').press('Enter');
    await page.getByText('Tide table could not be saved').waitFor();
    expect(await focused(page)).toBe('Mark done Tide table');
    expect(await list(page).locator('.heading span').innerText()).toBe('16');
  });

  test.for([
    ['How to measure', 'Read just now', 'readLesson'],
    ['Boat list', 'Read just now', 'readItem'],
    ['Field photos', 'map.pdf', 'readItem'],
    ['Practice test', 'Start on Ed', undefined],
  ] as const)(
    '%s opens as in the page of its unit, and is not done by that',
    async ([name, words, asked], { open }) => {
      const page = await open('todayMaterial');
      await button(page, 'Show 12 more').click();
      await toDo(page, name).getByRole('link').press('Enter');
      await page.locator('main').getByText(words).first().waitFor();
      expect(await page.locator('h1').innerText()).toContain('ABC1001');
      const sent = ['opened', ...(asked ? [asked] : [])];
      expect(await page.evaluate('window.sent')).toEqual(sent);
      // Back on Today it still stands there; the unit opens on its weeks.
      await page.goBack();
      await button(page, 'Show 12 more').click();
      await toDo(page, name).waitFor();
      await page.getByRole('link', { name: /^ABC1002/ }).click();
      await page
        .getByRole('link', { name: /^ABC1001/ })
        .first()
        .click();
      await page.locator('.week-items h2').waitFor();
      expect(await page.locator('.week-items h2').innerText()).toBe(IN_WEEK);
      expect(await page.evaluate('window.sent')).toEqual(sent);
    },
  );

  test('a folder whose files stand in its week is not read again', async ({
    open,
  }) => {
    const page = await open('todayFolderInWeek');
    await toDo(page, 'Field photos').getByRole('link').press('Enter');
    await page.locator('.week-items').getByText('kelp.jpg').waitFor();
    expect(await page.evaluate('window.sent')).toEqual(['opened']);
  });

  test('a file opens with one press, and a link leads to Moodle', async ({
    open,
  }) => {
    const page = await open('todayMaterial');
    await toDo(page, 'Slides 10').getByRole('link').press('Enter');
    await page.locator('.viewer iframe').waitFor();
    expect(await page.evaluate('window.sent')).toEqual(['opened', 'openFile']);
    await page.goBack();
    const link = toDo(page, 'Tide table').getByRole('link');
    expect(await link.getAttribute('href')).toMatch(
      /^https:\/\/learning\.monash\.edu\/mod\/url\/view\.php\?id=\d+$/,
    );
    expect(await link.getAttribute('target')).toBe('_blank');
  });

  test('"Nothing left to do" only when all was read, and gaps have their names', async ({
    open,
  }) => {
    const words = async (name: ScreenName) =>
      (await list(await open(name)).innerText()).replace(/\s*\n\s*/g, ' | ');
    expect(await words('todayAllDone')).toBe(
      'Materials to do | Nothing left to do',
    );
    expect(await words('todayMaterialGaps')).toBe(
      'Materials to do | Not read yet: ABC1004, Ed | Not read in the last update: ABC1003',
    );
  });

  const newGrades = (page: Page) =>
    page.locator('.today section', { hasText: 'New grades' });

  test('an assignment graded in the last 24 hours stands there with its mark, by keyboard (P-13)', async ({
    open,
  }) => {
    const page = await open('todayGrades');
    const panel = newGrades(page);
    expect(await panel.locator('.heading').innerText()).toMatch(
      /^New grades\s+2$/,
    );
    const rows = panel.locator('li .notice');
    expect(
      (await rows.allInnerTexts()).map((text) =>
        text.replace(/\s*\n\s*/g, ' | '),
      ),
    ).toEqual([
      'Safety briefing | ABC1001 | Satisfactory',
      'Mud cores | ABC1001 | 14 / 20',
    ]);
    await rows.last().press('Enter');
    const card = panel.locator('.card:popover-open');
    await card.waitFor();
    const said = (await card.innerText()).replace(/\s*\n\s*/g, ' | ');
    expect(said).toMatch(
      /^Grade, ABC1001 .* \| Mud cores \| 14 \/ 20 \| Graded /,
    );
    expect(said).toContain('Label every core.');
    expect(
      await card.getByRole('link', { name: /Moodle/ }).getAttribute('href'),
    ).toMatch(
      /^https:\/\/learning\.monash\.edu\/mod\/assign\/view\.php\?id=\d+$/,
    );
    await card.getByRole('link', { name: 'All grades' }).press('Enter');
    await page.getByRole('heading', { name: 'Grades' }).waitFor();
    expect(
      await page.locator('.parts').locator('[aria-current]').innerText(),
    ).toBe('Grades');
  });

  test('no new grade is a heading alone, and a unit that was not read is named', async ({
    open,
  }) => {
    const words = async (name: ScreenName) =>
      (await newGrades(await open(name)).innerText()).replace(
        /\s*\n\s*/g,
        ' | ',
      );
    expect(await words('todayMaterial')).toBe('New grades');
    expect(await words('todayGradesUnread')).toBe(
      'New grades | Grades not read: ABC1002, ABC1003',
    );
  });

  test('offline, a mark still works, and what needs a connection cannot be pressed', async ({
    open,
  }) => {
    const page = await open('todayMaterial');
    await page.context().setOffline(true);
    await page.getByText('Offline — updated 09:38').waitFor();
    expect(await toDo(page, 'Tide table').getByRole('link').count()).toBe(0);
    await button(page, 'Mark done Tide table').click();
    await button(page, 'Undo Tide table').waitFor();
  });

  const EVERY = [...Object.keys(TODAY_SCREENS), ...ON_TODAY, 'neverRead'];
  test.for(
    EVERY.flatMap((state) => [
      [state as ScreenName, 'en'] as const,
      [state as ScreenName, 'zh-CN'] as const,
    ]),
  )(
    'not a word on marking read: %s, %s',
    async ([state, language], { open }) => {
      const page = await open(state, { at: 'today', language });
      expect(await page.locator('body').innerText()).not.toMatch(
        /mark (all )?read|标为已读/i,
      );
    },
  );
});

describe.concurrent('Manage units', () => {
  const box = (page: Page, name: string) =>
    page.locator('main section', { has: page.getByRole('heading', { name }) });
  const codes = (page: Page, name: string) =>
    box(page, name).locator('li b').allTextContents();

  test('two groups with their counts, and when a completed unit was updated', async ({
    open,
  }) => {
    const page = await open('twentyUnits');
    expect(await page.title()).toBe('Manage units · Unidock');
    expect(await page.locator('main .heading').allInnerTexts()).toEqual([
      'This semester\n8',
      'Completed\n12',
    ]);
    const completed = box(page, 'Completed').locator('li').first();
    expect(await completed.innerText()).toContain('Updated Tue 30 Jun 13:05');
    const none = await open('noUnits');
    expect(await none.locator('main').innerText()).toBe(
      'Manage units\nThis semester\nCompleted',
    );
  });

  test('each unit stands there once, with where it is', async ({ open }) => {
    const page = await open('unitsOnEd');
    const rows = async (name: string) =>
      (await box(page, name).locator('li > span').allInnerTexts()).map((row) =>
        row.replaceAll('\n', ' '),
      );
    expect(await rows('This semester')).toEqual([
      'ABC10** Peer tutors On Ed',
      'ABC1001 Coastal Biology - S2 2026 On Moodle and Ed',
      'ABC1002 Statistics for Fieldwork - S2 2026 On Moodle and Ed',
      'ABC1003 Cities and Water - S2 2026 On Moodle',
    ]);
    await button(page, /^Move to Completed ABC10\*\*/).press('Enter');
    expect(await rows('Completed')).toEqual(['ABC10** Peer tutors On Ed']);
  });

  test('one button moves a unit, either way, and the next one has the focus', async ({
    open,
  }) => {
    const page = await open('fourUnits');
    await button(page, /^Move to Completed ABC1002/).focus();
    await page.keyboard.press('Enter');
    expect(await codes(page, 'Completed')).toEqual(['ABC1002']);
    expect(await focused(page)).toContain('ABC1003');
    expect(await page.getByText('ABC1002 is now in Completed').count()).toBe(1);
    // The last one of the group: the focus goes to the one before.
    await button(page, /^Move to Completed ABC1004/).press('Enter');
    expect(await focused(page)).toContain('ABC1003');
    for (const _ of [1, 2]) await page.keyboard.press('Enter');
    expect(await codes(page, 'This semester')).toEqual([]);
    expect(await focused(page)).toBe('Manage units');

    await button(page, /^Move back ABC1002/).press('Enter');
    expect(await codes(page, 'This semester')).toEqual(['ABC1002']);
  });

  test('a completed unit is nowhere on Deadlines, and back when moved back', async ({
    open,
  }) => {
    const page = await open('completedUnit');
    const main = page.locator('main');
    expect(await main.innerText()).toContain('Flood map report');
    expect(await main.innerText()).not.toMatch(/ABC100[12]|Weekly quiz/);
    await button(page, 'All units').click();
    expect(await card(page).innerText()).not.toMatch(/ABC100[12]/);
  });

  test('the menu leads to both pages, and the keyboard to their title', async ({
    open,
  }) => {
    const page = await open('fourUnits', { at: 'deadlines' });
    const link = page.getByRole('link', { name: 'Manage units' });
    const title = page.locator('h1:focus');
    await link.press('Enter');
    await title.filter({ hasText: 'Manage units' }).waitFor();
    expect(await link.getAttribute('aria-current')).toBe('page');
    await button(page, /^Move to Completed ABC1001/).click();
    await page.getByRole('link', { name: 'Deadlines' }).press('Enter');
    await title.filter({ hasText: 'Wednesday 14 October' }).waitFor();
    expect(await page.locator('main').innerText()).not.toContain('Weekly quiz');
  });

  test('a unit that could not be moved stays, and it is said', async ({
    open,
  }) => {
    const page = await open('fault', { at: 'units' });
    await button(page, /^Move to Completed ABC1001/).click();
    await page.getByText('ABC1001 could not be moved').waitFor();
    expect(await codes(page, 'Completed')).toEqual([]);
  });

  test('nothing of it is shown to another account', async ({ open }) => {
    const page = await open('otherAccount', { at: 'units' });
    expect(await page.locator('main li').count()).toBe(0);
    expect(await page.locator('main h2').innerText()).toContain(
      'different account',
    );
  });
});

describe.concurrent('the page of a unit', () => {
  const weeks = (page: Page) =>
    page.getByRole('list', { name: 'Weeks' }).getByRole('button');
  /** Without the texts that stand between them. */
  const items = (page: Page) =>
    page.locator('.week-items > ul > li:has(> .row, > .markable)');
  /** Some rows have a button beside them. */
  const rows = (page: Page) =>
    items(page).locator('> .row, > .markable > .row');
  const parts = (page: Page) =>
    page.getByRole('navigation', { name: 'Parts of this unit' });
  const lines = async (page: Page) =>
    (await rows(page).allInnerTexts()).map((text) =>
      text.replace(/\s*\(opens in a new tab\)/, '').split('\n'),
    );
  const sent = (page: Page) =>
    page.evaluate(() => (window as unknown as { sent: string[] }).sent);

  test('the menu names the units of this semester and leads to each', async ({
    open,
  }) => {
    const page = await open('unit', { at: 'today' });
    const menu = page.getByRole('navigation', { name: 'Main' });
    const link = menu.getByRole('link', { name: 'ABC1001 Coastal Biology' });
    expect(await menu.locator('li b').allTextContents()).toHaveLength(9);
    await link.press('Enter');
    await page.locator('h1:focus', { hasText: 'ABC1001' }).waitFor();
    expect(await page.title()).toBe('ABC1001 · Unidock');
    expect(await menu.locator('[aria-current]').innerText()).toContain(
      'ABC1001',
    );
    await parts(page).getByRole('link', { name: 'Deadlines' }).press('Enter');
    await page.locator('main h2', { hasText: 'Next week' }).waitFor();
    // Another part of the same page: the keyboard stays where it was.
    expect(await focused(page)).toBe('Deadlines');
  });

  test('it opens on the week that Moodle marks, which stands first, the others in their order', async ({
    open,
  }) => {
    const page = await open('unit');
    const names = await weeks(page).locator('> span').allTextContents();
    expect(names).toEqual([
      'Week 10: Estuaries',
      'Start here',
      ...Array.from({ length: 9 }, (_, n) => `Week ${n + 1}`),
      'Week 11',
    ]);
    // Nothing stands in it, and this one stands on the page of its week.
    expect(names).not.toContain('Week 12');
    expect(names).not.toContain('Lab: the salt wedge');
    expect(await page.locator('.week-items h2').innerText()).toBe(
      'Week 10: Estuaries',
    );
    expect(await page.locator('.progress').innerText()).toBe('18 of 24 done');
    await weeks(page).filter({ hasText: 'Week 7' }).press('Enter');
    expect(await lines(page)).toEqual([
      ['Reading for week 7', 'Page, Done on Moodle'],
      ['Weekly quiz 7', 'Quiz, Done on Moodle'],
    ]);
    expect(await focused(page)).toContain('Week 7');
  });

  test('each item says what it is and how it stands, and opens on Moodle', async ({
    open,
  }) => {
    const page = await open('unit');
    const said = await lines(page);
    expect(said.slice(0, 7)).toEqual([
      ['How an estuary fills', 'Page, Done on Moodle'],
      ['Slides 10', 'File, Not done yet'],
      ['Field photos', 'Folder'],
      ['Tide table', 'Link'],
      ['Learning Capture', 'Tool'],
      ['Weekly notes', 'Assignment, Not done yet'],
      ['Practice package', 'Activity'],
    ]);
    expect(said.slice(8)).toEqual([
      ['Old lab plan', 'Page, No longer on Moodle'],
      [
        'Safety on the mudflats',
        'Page, Not done yet, Opens when you view it, because viewing counts on Moodle',
      ],
      ['Boat list', 'Page'],
      ['Lab questions', 'Quiz'],
    ]);
    // It is empty on Moodle too.
    expect(await page.getByText('Technology help').count()).toBe(0);
    const link = rows(page).and(page.locator('a'));
    expect(await link.nth(1).getAttribute('href')).toBe(`#${SLIDES_AT}`);
    expect(await link.nth(2).getAttribute('href')).toMatch(
      /^https:\/\/learning\.monash\.edu\/mod\/url\/view\.php\?id=\d+$/,
    );
    expect(await link.nth(0).getAttribute('href')).toBe(`#${TEXTS_AT.read}`);
    await weeks(page).filter({ hasText: 'Week 11' }).click();
    expect(await lines(page)).toEqual([
      ['Weekly quiz 11', 'Quiz, Not open to you on Moodle yet'],
    ]);
    // There is nothing to open of one that is not open yet.
    expect(await link.count()).toBe(0);
  });

  test('what no site keeps track of has "Mark done", also in a completed unit (P-30)', async ({
    open,
  }) => {
    const named = (page: Page) =>
      page
        .locator('.week-items')
        .getByRole('button', { name: /^(Mark done|Undo)/ })
        .allInnerTexts();
    for (const state of ['unit', 'unitCompleted'] as const) {
      const page = await open(state);
      await rows(page).first().waitFor();
      expect(
        (await named(page)).map((words) => words.split(/\s/).at(-1)),
      ).toEqual([
        'photos',
        'table',
        'Capture',
        'package',
        expect.any(String),
        'list',
      ]);
      const progress = await page.locator('.progress').innerText();
      await button(page, 'Mark done Boat list').press('Enter');
      await button(page, 'Undo Boat list').waitFor();
      expect(await focused(page)).toMatch(/^Undo\s*Boat list$/);
      expect((await lines(page)).at(-2)).toEqual([
        'Boat list',
        'Page, Marked done in Unidock',
      ]);
      expect(await page.getByText('Boat list is now done').count()).toBe(1);
      // Progress counts only what the sites keep track of.
      expect(await page.locator('.progress').innerText()).toBe(progress);
      expect(await findings(page)).toEqual([]);
    }
    const failing = await open('unitFault');
    await button(failing, 'Mark done Boat list').press('Enter');
    await failing.getByText('Boat list could not be saved').waitFor();
    expect(await button(failing, 'Mark done Boat list').count()).toBe(1);
  });

  test('a package with a mark whose deadline is over needs no press (P-26)', async ({
    open,
  }) => {
    const page = await open('unitWithMark');
    await rows(page).first().waitFor();
    expect(await lines(page)).toContainEqual([
      'Practice package',
      'Activity, Has a mark on Moodle',
    ]);
    expect(await button(page, 'Mark done Practice package').count()).toBe(0);
  });

  test('a week shows the text between its items, and those inside it', async ({
    open,
  }) => {
    const page = await open('unit');
    const all = page.locator('.week-items');
    expect(await all.innerText()).toMatch(
      /This week the tide does the teaching\.\s+Read these before the lab\. Bring boots[\s\S]*Slides 10[\s\S]*Pages 4 to 9 are for the lab\.[\s\S]*Lab: the salt wedge\s+What to bring\s+Boots\s+A notebook\s+Lab questions/,
    );
    expect(await all.locator('h3').allTextContents()).toEqual([
      'Lab: the salt wedge',
    ]);
    // What is said about an item stands right below it.
    const [row, words] = await Promise.all(
      ['Slides 10', 'Pages 4 to 9 are for the lab.'].map((text) =>
        all.getByText(text).boundingBox(),
      ),
    );
    const gap = (words?.y ?? 0) - (row?.y ?? 0);
    expect(gap).toBeGreaterThan(20);
    expect(gap).toBeLessThan(80);
    // A header that folds its part open is words here, not a way.
    expect(await all.getByRole('link', { name: 'What to bring' }).count()).toBe(
      0,
    );
    expect(
      await all.getByRole('link', { name: /^boots/ }).getAttribute('href'),
    ).toBe('https://learning.monash.edu/mod/page/view.php?id=9');
  });

  test('a text page opens inside Unidock by keyboard, and the way back leads to its row', async ({
    open,
  }) => {
    const page = await open('unit');
    await items(page)
      .getByRole('link', { name: /^How an estuary/ })
      .press('Enter');
    const viewer = page.locator('.viewer');
    await viewer.waitFor();
    expect(await focused(page)).toBe('How an estuary fills');
    // The press read it anew.
    await viewer.getByText('Read just now.').waitFor();
    expect(await sent(page)).toEqual(['opened', 'readItem']);
    await viewer
      .getByRole('link', { name: 'Back to Week 10: Estuaries' })
      .press('Enter');
    await page.locator('.week-items').waitFor();
    expect(await focused(page)).toContain('How an estuary fills');
  });

  test('it shows the text with its pictures, and names what it cannot show', async ({
    open,
  }) => {
    const page = await open('unit', { at: TEXTS_AT.read });
    const viewer = page.locator('.viewer');
    const said = await viewer.innerText();
    expect(said).toMatch(/Read 09:38[\s\S]*Salt below, fresh above/);
    expect(said).toMatch(/Tide film Opens on Moodle/);
    expect(await viewer.locator('iframe, script, form').count()).toBe(0);
    expect(await viewer.locator('td').allTextContents()).toEqual([
      'High',
      '31',
    ]);
    // The address alone reads nothing: that might count as viewed.
    expect(await sent(page)).toEqual(['opened']);
  });

  test('one that viewing ticks waits for a press, also when its address is opened', async ({
    open,
  }) => {
    const page = await open('unit', { at: TEXTS_AT.waiting });
    const viewer = page.locator('.viewer');
    expect(await viewer.innerText()).toContain(
      'Opens when you view it, because viewing counts on Moodle',
    );
    await page.reload();
    await viewer.waitFor();
    expect(await sent(page)).toEqual(['opened']);
    await button(page, 'View it now').press('Enter');
    await viewer.getByText('Read just now.').waitFor();
    expect(await sent(page)).toEqual(['opened', 'readItem']);
  });

  test('each state of a text is said: not read, on its way, failed, gone', async ({
    open,
  }) => {
    const page = await open('unit', { at: TEXTS_AT.notRead });
    expect(await page.locator('.viewer').innerText()).toContain(
      'This has not been read yet.',
    );
    const slow = await open('unitReading', { at: TEXTS_AT.notRead });
    await button(slow, 'Read it now').click();
    await slow.locator('.viewer [aria-busy=true]').waitFor();
    const old = await open('unitReading');
    await old.getByRole('link', { name: /^How an estuary/ }).click();
    const viewer = old.locator('.viewer');
    expect(await viewer.innerText()).toMatch(
      /Read 09:38, Updating…[\s\S]*Salt below/,
    );
    const failed = await open('unitFault', { at: TEXTS_AT.notRead });
    await button(failed, 'Read it now').click();
    await failed.getByText('This could not be read just now.').waitFor();
    expect(await button(failed, 'Try again').count()).toBe(1);
    const gone = await open('unit', { at: TEXTS_AT.gone });
    const said = await gone.locator('.viewer').innerText();
    expect(said).toMatch(/No longer on Moodle[\s\S]*Meet at the pier/);
    expect(said).not.toContain('Open on Moodle');
  });

  test('with the network off a saved text still opens, and the others say why not', async ({
    open,
  }) => {
    const page = await open('unit');
    await page.context().setOffline(true);
    await page.getByText('Needs a connection').first().waitFor();
    await items(page)
      .getByRole('link', { name: /^How an estuary/ })
      .click();
    const viewer = page.locator('.viewer');
    await viewer.getByText('Salt below, fresh above').waitFor();
    // Nothing was asked for, and the picture is named.
    expect(await sent(page)).toEqual(['opened']);
    await viewer.getByText('The salt wedge').waitFor();
    await page.goBack();
    await items(page)
      .getByRole('link', { name: /^Boat list/ })
      .click();
    await viewer.getByText('Needs a connection').waitFor();
    expect(await button(page, 'Read it now').isDisabled()).toBe(true);
  });

  test('the slides of a week open inside Unidock by keyboard, and Tab leads in and out of them', async ({
    open,
  }) => {
    const page = await open('unit');
    await items(page)
      .getByRole('link', { name: /^Slides 10/ })
      .press('Enter');
    const frame = page.locator('.viewer iframe');
    await frame.waitFor();
    expect(await focused(page)).toBe('Slides 10');
    expect(await frame.getAttribute('title')).toBe('Slides 10');
    expect(await frame.getAttribute('src')).toMatch(/^blob:/);
    expect(await page.locator('.viewer').innerText()).toContain(
      'Estuaries.pdf',
    );
    expect(await sent(page)).toEqual(['opened', 'openFile']);
    const inside = () =>
      page.evaluate(() => document.activeElement?.tagName === 'IFRAME');
    const way: boolean[] = [];
    // The browser's own viewer swallows the key until it has loaded.
    const end = Date.now() + 15_000;
    while (Date.now() < end && way.at(-1) !== false) {
      await page.keyboard.press('Tab');
      const now = await inside();
      if (now || way.length > 0) way.push(now);
    }
    expect([way[0], way.at(-1)]).toEqual([true, false]);
    await page
      .getByRole('link', { name: 'Back to Week 10: Estuaries' })
      .press('Enter');
    await focusOn(page, 'Slides 10');
  });

  test('a file is fetched only by a press, and forgotten once it is left', async ({
    open,
  }) => {
    const page = await open('unit', { at: SLIDES_AT });
    const viewer = page.locator('.viewer');
    expect(await viewer.innerText()).toContain(
      'Files are not kept here. This one is fetched when you open it.',
    );
    expect(await sent(page)).toEqual(['opened']);
    await button(page, 'Open it').press('Enter');
    await viewer.locator('iframe').waitFor();
    await viewer.getByRole('link', { name: /^Back to/ }).click();
    await items(page).first().waitFor();
    await page.goBack();
    await viewer.getByText('Files are not kept here.').waitFor();
    expect(await viewer.locator('iframe').count()).toBe(0);
    expect(await sent(page)).toEqual(['opened', 'openFile']);
    // A press that opens another tab fetches nothing in this one.
    await page.goForward();
    await items(page)
      .getByRole('link', { name: /^Slides 10/ })
      .click({ modifiers: ['Control'] });
    expect(await sent(page)).toEqual(['opened', 'openFile']);
  });

  test('a file that is no PDF, or is not there, says so and what can be done', async ({
    open,
  }) => {
    const page = await open('unit', { at: SLIDES_AT });
    const viewer = page.locator('.viewer');
    const ways = () =>
      viewer
        .locator('.instead')
        .locator('a, button')
        .evaluateAll((all) => all.map((one) => one.firstChild?.textContent));
    const said: Record<string, [RegExp, string[]]> = {
      signedOut: [
        /Moodle has signed you out\./,
        ['Open Moodle sign-in', 'Try again'],
      ],
      refused: [/Moodle did not give this file\./, ['Try again']],
      elsewhere: [/on a site that Unidock may not read/, ['Try again']],
      unreachable: [/could not be fetched just now/, ['Try again']],
      tooLarge: [/This PDF is too large/, ['Download']],
      other: [/Unidock shows PDF files only/, ['Download']],
    };
    for (const [kind, [words, buttons]] of Object.entries(said)) {
      if (kind === 'other') await page.reload();
      await becomes(page, kind as keyof typeof FILES);
      await button(page, /^(Open it|Try again)$/).click();
      await viewer.getByText(words).waitFor();
      expect(await ways()).toEqual(buttons);
      expect(await viewer.locator('iframe').count()).toBe(0);
      expect(await findings(page)).toEqual([]);
      expect(await viewer.locator('.posted').allTextContents()).toEqual(
        kind === 'tooLarge'
          ? ['Estuaries.pdf, 310.0 MB']
          : kind === 'other'
            ? ['Estuaries.pptx, 2.5 MB']
            : [],
      );
      if (kind === 'tooLarge')
        expect(
          await viewer
            .getByRole('link', { name: /^Download/ })
            .getAttribute('href'),
        ).toMatch(/\/mod\/resource\/view\.php\?id=\d+&redirect=1$/);
    }
    const slow = await open('unitReading', { at: SLIDES_AT });
    await button(slow, 'Open it').click();
    await slow.locator('.viewer [aria-busy=true]').waitFor();
    await slow.getByText('Fetching the file…').waitFor();
    const failed = await open('unitFault', { at: SLIDES_AT });
    await button(failed, 'Open it').click();
    await failed.getByText('could not be fetched just now').waitFor();
  });

  test('with the network off a file says that it needs a connection', async ({
    open,
  }) => {
    const page = await open('unit');
    await page.context().setOffline(true);
    await page.getByText('Needs a connection').first().waitFor();
    await items(page)
      .getByRole('link', { name: /^Slides 10/ })
      .click();
    await page.locator('.viewer').getByText('Needs a connection').waitFor();
    expect(await button(page, 'Open it').isDisabled()).toBe(true);
    expect(await sent(page)).toEqual(['opened']);
  });

  test('a PDF in a folder opens inside Unidock, and the way back leads to its folder', async ({
    open,
  }) => {
    const page = await open('unit');
    const folder = page.getByRole('button', { name: /^Field photos/ });
    await folder.click();
    const files = page.locator('.files li a');
    expect(await files.locator('small').allTextContents()).toEqual([
      'Download',
      'Download',
      'PDF',
    ]);
    await files.nth(2).press('Enter');
    const viewer = page.locator('.viewer');
    await viewer.locator('iframe').waitFor();
    expect(await focused(page)).toBe('map.pdf');
    await viewer.getByRole('link', { name: /^Back to/ }).press('Enter');
    await focusOn(page, 'Field photos');
    expect(await files.count()).toBe(3);
    // Its address alone leads to its week.
    await page.goBack();
    await page.locator('.week-items').waitFor();
    expect(await viewer.count()).toBe(0);
  });

  test('a folder opens in place and lists its files, each on Moodle', async ({
    open,
  }) => {
    const page = await open('unitFault');
    const folder = page.getByRole('button', { name: /^Field photos/ });
    expect(await folder.getAttribute('aria-expanded')).toBe('false');
    await folder.press('Enter');
    expect(await folder.getAttribute('aria-expanded')).toBe('true');
    // A new try failed: what was saved stays, and that is said.
    await page.getByText('It is shown as it was 09:38').waitFor();
    const files = page.locator('.files li a');
    expect(await files.locator('b').allTextContents()).toEqual([
      'Site A / mud.jpg',
      'Site A / reeds.jpg',
      'map.pdf',
    ]);
    expect(await files.first().getAttribute('href')).toMatch(
      /^https:\/\/learning\.monash\.edu\/pluginfile\.php\//,
    );
    await folder.press('Enter');
    expect(await files.count()).toBe(0);
  });

  test('what could not be read in three syncs is named, with the ways there', async ({
    open,
  }) => {
    const page = await open('unitMissed');
    const banner = page.locator('main .banner', { hasText: 'could not be' });
    expect(await banner.innerText()).toMatch(
      /^2 items could not be read: Read these before the lab\.[\s\S]*Boat list/,
    );
    expect(await banner.getByRole('link').count()).toBe(2);
    await banner.getByRole('button', { name: 'Sync now' }).click();
    expect(await sent(page)).toEqual(['opened', 'syncNow']);
  });

  test('the ways to both sites, and that lessons are not read yet', async ({
    open,
  }) => {
    const page = await open('unit');
    const to = (name: RegExp) =>
      page.locator('main').getByRole('link', { name }).getAttribute('href');
    expect(await to(/^Open on Ed/)).toBe('https://edstem.org/au/courses/901');
    expect(await to(/^Open lessons on Ed/)).toBe(
      'https://edstem.org/au/courses/901/lessons',
    );
    expect(await page.locator('main').innerText()).toContain(
      'Its lessons on Ed have not been read yet.',
    );
    expect(await page.locator('.nearest').innerText()).toMatch(
      /Next deadline\nWeekly quiz 10[\s\S]*Newest announcement\nBoats leave/,
    );
  });

  test('its parts hold only what is of this unit', async ({ open }) => {
    const news = await open('unit', { at: 'unit/moodle:1/announcements' });
    expect(await news.locator('.notice .unit').allTextContents()).toEqual([
      'ABC1001',
      'ABC1001',
    ]);
    const due = await open('unit', { at: 'unit/moodle:1/deadlines' });
    const said = await due.locator('main').innerText();
    expect(said).toContain('Weekly quiz 10');
    expect(said).not.toContain('Flood map report');
  });

  test('what was not read is never shown as nothing there', async ({
    open,
  }) => {
    const says = async (screen: ScreenName) =>
      (await open(screen)).locator('main').innerText();
    expect(await says('unitNotRead')).toContain(
      'The material of this unit has not been read yet.',
    );
    const loading = await open('unitLoading');
    expect(await loading.locator('main [aria-busy=true]').count()).toBe(1);
    expect(await says('unitOld')).toContain(
      'could not be read in the last update. It is shown as it was yesterday 21:14.',
    );
    expect(await says('unitEmpty')).toContain(
      'There is no material on Moodle yet',
    );
    for (const screen of ['unitSignedOut', 'unitCannotRead'] as const) {
      const said = await says(screen);
      expect(said).toContain('Showing data from');
      expect(said).toContain('How an estuary fills');
    }
  });

  /** Each row of the grades, without the words for screen readers only. */
  const gradeRows = async (page: Page) =>
    (await page.locator('.grade:visible').allInnerTexts()).map((text) =>
      text
        .replace(/(Worth|Score|Points)\s*/g, '')
        .replace(/\s*\/\s*/, ' / ')
        .split(/\s*\n\s*/)
        .filter(Boolean)
        .join(' | '),
    );

  test('"Grades" shows each part with its mark, its highest mark and its feedback, by keyboard (P-23)', async ({
    open,
  }) => {
    const page = await open('unit');
    await parts(page).getByRole('link', { name: 'Grades' }).press('Enter');
    await page.getByRole('heading', { name: 'Grades' }).waitFor();
    expect(await focused(page)).toBe('Grades');
    const quizzes = 'Quizzes | 5 of 6 marked | 34.75 / 50';
    const before = await gradeRows(page);
    expect(before[0]).toMatch(
      /^Shore survey report \(25%\) \| 62\.5 \/ 80 \| What went well \| A clear method.*See the sample report/,
    );
    expect(before.slice(1)).toEqual([
      quizzes,
      'Labs in the field | 2 of 3 marked | 14 / 20',
      'Mud cores | 14 / 20 | Label every core.',
      'Salt wedge | Not marked',
      'Field manners | Satisfactory',
      'Attendance | 85.00 %',
      'Other activities | 2 of 2 marked | 1,250 / 2,000',
      expect.stringMatching(/^A_package.* \| 1,250 \/ 2,000$/),
      'Practice package | 5',
      'Essay on the tides | Not marked',
    ]);
    // More than three stay folded until they are asked for.
    await button(page, /^Quizzes/).press('Enter');
    const after = await gradeRows(page);
    expect(after.slice(1, 8)).toEqual([
      quizzes,
      'Weekly quiz 1 | 9 / 10',
      'Weekly quiz 2 | 7.5 / 10',
      'Weekly quiz 3 | 0 / 10',
      'Weekly quiz 4 | 10 / 10',
      'Weekly quiz 5 | 8.25 / 10',
      'Weekly quiz 6 | Not marked',
    ]);
    expect(
      await page
        .locator('.grades')
        .getByRole('link', { name: /^Open grades in Moodle/ })
        .getAttribute('href'),
    ).toBe('https://learning.monash.edu/grade/report/user/index.php?id=1');
    expect(
      await page
        .getByRole('link', { name: /^See the sample report/ })
        .getAttribute('href'),
    ).toBe('https://learning.monash.edu/mod/page/view.php?id=9');
  });

  test('grades that are not there, not read or old are told apart', async ({
    open,
  }) => {
    const says = async (screen: ScreenName) => {
      const page = await open(screen);
      const pane = page.locator('.parts ~ .panel');
      return {
        text: (await pane.locator('p').allInnerTexts()).slice(0, 1),
        rows: (await gradeRows(page)).length > 0,
        link: (await pane.getByRole('link').count()) > 0,
        busy: (await pane.getAttribute('aria-busy')) === 'true',
      };
    };
    const nothing = { rows: false, link: false, busy: false };
    expect(await says('unitGradesNone')).toEqual({
      ...nothing,
      text: ['No grades released yet'],
      link: true,
    });
    expect(await says('unitGradesNoPage')).toEqual({
      ...nothing,
      text: ['Moodle has no grade page for you in this unit.'],
    });
    expect(await says('unitGradesNotRead')).toEqual({
      ...nothing,
      text: ['Not read yet'],
    });
    expect(await says('unitGradesLoading')).toEqual({
      ...nothing,
      text: [],
      busy: true,
    });
    expect(await says('unitGradesFailed')).toEqual({
      ...nothing,
      text: ['Grades can’t be shown right now'],
      link: true,
    });
    expect(await says('unitGradesOld')).toEqual({
      text: [
        'The grades could not be read in the last update. They are shown as they were yesterday 21:14.',
      ],
      rows: true,
      link: true,
      busy: false,
    });
  });

  const note = (page: Page) => page.locator('.grades .note').allInnerTexts();
  const total = async (page: Page) =>
    (await page.locator('.total').innerText()).split(/\s*\n\s*/);

  test('percentages are checked, typed and saved by keyboard, and only then there is a total (P-23, P-35)', async ({
    open,
  }) => {
    const page = await open('unit', { at: 'unit/moodle:1/grades' });
    expect(await note(page)).toEqual([
      expect.stringMatching(
        /^Some names say what a part is worth\. Check the numbers and save them to see your total\./,
      ),
    ]);
    await button(page, 'Add percentages').press('Enter');
    const fields = page.locator('.percent input');
    const first = page.getByLabel(
      'Shore survey report (25%), percent of the unit',
    );
    await first.and(page.locator(':focus')).waitFor();
    expect(
      await fields.evaluateAll((all) =>
        all.map((one) => (one as HTMLInputElement).value),
      ),
    ).toEqual(['25', '', '', '', '', '']);
    const said = page.locator('.grades [role=status]');
    // A part with one item is called as its row is.
    await page.getByLabel('Essay on the tides, percent of the unit').waitFor();
    expect(await said.innerText()).toBe('Adds up to 25% so far');
    expect(await page.getByText('From the name').count()).toBe(1);
    // Filled in is not saved.
    await page.getByRole('button', { name: 'Cancel' }).press('Enter');
    await button(page, 'Add percentages').and(page.locator(':focus')).waitFor();
    expect(await page.locator('.total').count()).toBe(0);

    await page.keyboard.press('Enter');
    await first.and(page.locator(':focus')).waitFor();
    for (const percent of ['25', '15', '15,5', '4.5', '', '40']) {
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.press('Delete');
      await page.keyboard.type(percent);
      // Past the group's own button to the next field.
      for (let i = 0; i < 4; i += 1) {
        await page.keyboard.press('Tab');
        if (await page.locator('.percent input:focus').count()) break;
      }
    }
    expect(await said.innerText()).toBe('Adds up to 100% so far');
    expect(await page.getByText('From the name').count()).toBe(0);
    await fields.last().press('Enter');
    await page.locator('.total').waitFor();
    expect(await focused(page)).toBe('Grades');
    expect((await total(page)).slice(0, 2)).toEqual([
      'Course total so far',
      expect.stringMatching(/^37\.\d ?\/ 100$/),
    ]);
    expect(await note(page)).toEqual([]);
    await button(page, 'Change percentages').press('Enter');
    expect(await fields.nth(2).inputValue()).toBe('15.5');
    expect(await page.getByText('From the name').count()).toBe(0);
  });

  test('the total adds what each mark brings, and says how much is marked', async ({
    open,
  }) => {
    const page = await open('unitGradesWorth');
    expect(await total(page)).toEqual([
      'Course total so far',
      '37.7 / 100',
      '50% of the unit is marked',
      '1 mark is not in points or has no highest mark, so it is not in the total.',
    ]);
    expect(await note(page)).toEqual([]);
    const rows = await gradeRows(page);
    expect(rows[1]).toMatch(
      /^Shore survey report \(25%\) \| 25% \| 62\.5 \/ 80 \| 19\.5/,
    );
    expect(rows.slice(2, 6)).toEqual([
      'Quizzes | 5 of 6 marked | 15% | 34.75 / 50 | 8.7',
      'Labs in the field | 2 of 3 marked | 15% | 14 / 20 | 5.3',
      'Mud cores | 7.5% | 14 / 20 | 5.3 | Label every core.',
      'Salt wedge | 7.5% | Not marked',
    ]);
    expect(rows.at(-1)).toBe('Essay on the tides | 40% | Not marked');
  });

  test('a total that is not complete, not there yet or not possible says so', async ({
    open,
  }) => {
    const short = await open('unitGradesShort');
    expect((await total(short))[1]).toBe('26.2 / 100');
    expect(await note(short)).toEqual([
      'The percentages add up to 40%, so the total is not complete.',
    ]);
    const unmarked = await open('unitGradesOpen');
    expect(await total(unmarked)).toEqual([
      'Course total so far',
      'Nothing marked yet',
    ]);
    const added = await open('unitGradesNew');
    expect(await added.locator('.total').count()).toBe(0);
    expect(await note(added)).toEqual([
      expect.stringMatching(/^A part has no percentage yet\./),
    ]);
    const plain = await open('unitGradesPlain');
    expect(await note(plain)).toEqual([
      expect.stringMatching(
        /^Moodle doesn’t show what each part is worth in this unit\./,
      ),
    ]);
    await button(plain, 'Add percentages').press('Enter');
    await plain.getByLabel('Only quiz, percent of the unit').waitFor();
  });

  test('percentages that cannot be right are not saved, and a failed save keeps them', async ({
    open,
  }) => {
    const page = await open('unitGradesFault');
    await button(page, 'Add percentages').press('Enter');
    const fields = page.locator('.percent input');
    const said = page.locator('.grades [role=status]');
    for (const [typed, says] of [
      ['-5', 'A percentage is a number from 0 to 100.'],
      ['120', 'A percentage is a number from 0 to 100.'],
      [
        '80.5',
        'The percentages add up to 105.5%. No more than 100% can be saved.',
      ],
    ] as const) {
      await fields.nth(1).fill(typed);
      await button(page, 'Save').press('Enter');
      expect(await said.innerText()).toBe(says);
    }
    await fields.nth(1).fill('75');
    await button(page, 'Save').press('Enter');
    await page
      .getByText('The percentages could not be saved. Please try again.')
      .waitFor();
    expect(await fields.nth(1).inputValue()).toBe('75');
  });

  test('a unit that is only on Ed has no grades, also by their address', async ({
    open,
  }) => {
    const page = await open('unitOnlyOnEd', { at: 'unit/ed:903/grades' });
    expect(await parts(page).getByRole('link').allInnerTexts()).toEqual([
      'Materials',
      'Announcements',
      'Deadlines',
      'Videos',
    ]);
    expect(await parts(page).locator('[aria-current]').innerText()).toBe(
      'Materials',
    );
  });

  test('a lesson stands in the week with its number, or under its own module', async ({
    open,
  }) => {
    const page = await open('unitLessons');
    const places = page.locator('.week-list button');
    const names = await places.locator('> span').allTextContents();
    expect([names.slice(0, 3), names.slice(-2)]).toEqual([
      [IN_WEEK, 'Start here', 'Week 1'],
      ['Extras', 'Lessons on Ed'],
    ]);
    const rows = async (place: string | RegExp) => {
      await places.filter({ hasText: place }).click();
      return page
        .locator('.week-items ul')
        .last()
        .locator('.row')
        .allInnerTexts();
    };
    expect(await rows('Extras')).toEqual([
      'Practice test\nEd lesson, 45 minutes, starts on Ed',
      'How to measure\nEd lesson, 0 of 3 slides done',
      'Old field notes\nEd lesson, No longer on Ed',
      'Empty so far\nEd lesson',
    ]);
    expect(await rows('Lessons on Ed')).toEqual([
      'Welcome\nEd lesson, Done on Ed',
    ]);
    expect(await rows('Week 12')).toEqual([
      'Week 12: Tide tables\nEd lesson, Not released yet',
    ]);
    // It leads nowhere.
    expect(await button(page, /^Week 12: Tide tables/).count()).toBe(0);
    expect(await rows(IN_WEEK)).toEqual([
      `${LESSON}\nEd lesson, 3 of 7 slides done`,
    ]);
    expect(await page.locator('.week-items h3').last().innerText()).toBe(
      'Lessons on Ed',
    );
    // Nothing says any more that they are not read.
    expect(await page.locator('main .banner').count()).toBe(0);
  });

  test('its slides count in the progress of its week and of the unit', async ({
    open,
  }) => {
    const share = async (screen: ScreenName) => {
      const page = await open(screen);
      const bar = page.locator('.progress progress');
      const week = page.locator('.week-list button', { hasText: IN_WEEK });
      return [
        Number(await bar.getAttribute('value')),
        Number(await bar.getAttribute('max')),
        await week.locator('small .unseen').innerText(),
      ] as const;
    };
    const [done, all, week] = await share('unit');
    const now = await share('unitLessons');
    // 3 of 7, 0 of 45 minutes' 3, 0 of 3 not released, 0 of 3, and 2 of 2.
    expect(now.slice(0, 2)).toEqual([done + 5, all + 18]);
    const [first = 0, second = 0] = (week.match(/\d+/g) ?? []).map(Number);
    expect(now[2]).toBe(`${first + 3} of ${second + 7} done`);
  });

  test('a lesson opens inside Unidock by keyboard, with its slides beside the open one, and the way back leads to its row', async ({
    open,
  }) => {
    const page = await open('unitLessons');
    await page.getByRole('link', { name: LESSON }).press('Enter');
    // The first one that is not done.
    await focusOn(page, 'What to count');
    expect(await focused(page)).toBe('What to count');
    const viewer = page.locator('.viewer');
    expect(await viewer.innerText()).toContain('Slide 4 of 7');
    expect(await viewer.innerText()).toContain('Count from the top left');
    expect(await page.locator('.slides li').allInnerTexts()).toHaveLength(7);
    const current = page.locator('.slides [aria-current=true]');
    expect(await current.innerText()).toContain('What to count');
    await button(page, 'Previous').press('Enter');
    await viewer.locator('iframe').waitFor();
    expect(await focused(page)).toBe('Field sheet');
    expect(await viewer.innerText()).toContain('Slide 3 of 7, Done on Ed');
    await button(page, 'Previous').press('Enter');
    await viewer.getByText('There is no text in it on Ed.').waitFor();
    await button(page, 'Previous').press('Enter');
    await focusOn(page, 'Where to start');
    expect(await focused(page)).toBe('Where to start');
    expect(await button(page, 'Previous').isDisabled()).toBe(true);
    expect(await sent(page)).toEqual(['opened', 'readLesson', 'openSlide']);
    await page.getByRole('link', { name: `Back to ${IN_WEEK}` }).press('Enter');
    await focusOn(page, LESSON);
  });

  test('a slide shows its text with pictures, and names what opens on Ed', async ({
    open,
  }) => {
    const on = 'https://edstem.org/au/courses/901/lessons/501/slides/';
    const page = await open('unitLessons', {
      lesson: [IN_WEEK, LESSON, 'Where to start'],
    });
    const viewer = page.locator('.viewer');
    const way = (name: RegExp | string) =>
      viewer.getByRole('link', { name }).last().getAttribute('href');
    expect(await viewer.getByAltText('The line').count()).toBe(1);
    expect(await viewer.locator('.text').innerText()).toMatch(
      /Start at the low tide line\.[\s\S]*Film of the day Opens on Ed/,
    );
    expect(await way(/^Opens on Ed/)).toBe(`${on}1`);
    expect(await way(/^Open on Ed/)).toBe(`${on}1`);
    const slides = page.locator('.slides');
    await slides.getByRole('button', { name: /Check yourself/ }).click();
    await onSlide(page, 'Check yourself');
    expect(await viewer.innerText()).toMatch(
      /limited number of attempts[^\n]*\s+Opens on Ed/,
    );
    expect(await way(/^Opens on Ed/)).toBe(`${on}5`);
    await slides.getByRole('button', { name: /Add up the counts/ }).click();
    await onSlide(page, 'Add up the counts');
    expect(await viewer.innerText()).toMatch(
      /adds up one frame[\s\S]*Code task\s+Opens on Ed/,
    );
    await button(page, 'Next').click();
    await onSlide(page, 'No title');
    expect(await focused(page)).toBe('No title');
    expect(await viewer.innerText()).toMatch(
      /A part that cannot be shown here\s+Opens on Ed/,
    );
    expect(await button(page, 'Next').isDisabled()).toBe(true);
  });

  test('a timed lesson shows its length and starts on Ed; nothing of it is asked for', async ({
    open,
  }) => {
    const page = await open('unitLessons', {
      lesson: ['Extras', 'Practice test'],
    });
    const viewer = page.locator('.viewer');
    expect(await focused(page)).toBe('Practice test');
    expect(await viewer.innerText()).toContain('45 minutes, once you start.');
    expect(
      await viewer
        .getByRole('link', { name: /^Start on Ed/ })
        .getAttribute('href'),
    ).toBe('https://edstem.org/au/courses/901/lessons/502');
    expect(await sent(page)).toEqual(['opened']);
  });

  test('each state of a lesson is said: not read, on its way, failed, empty, gone', async ({
    open,
  }) => {
    const measure = ['Extras', 'How to measure'] as const;
    const page = await open('unitLessons', { lesson: measure });
    await page.locator('.viewer').getByText('Fresh.').waitFor();
    const slow = await open('unitLessonsReading', { lesson: measure });
    expect(await slow.locator('.viewer [aria-busy=true]').count()).toBe(1);
    // What was read before is there at once.
    const known = await open('unitLessonsReading', {
      lesson: [IN_WEEK, LESSON],
    });
    expect(await known.locator('.viewer').innerText()).toMatch(
      /Read [^\n]*Updating[\s\S]*Count from the top left/,
    );
    const failed = await open('unitLessonsFault', { lesson: measure });
    await failed.getByText('This could not be read just now.').waitFor();
    await button(failed, 'Try again').click();
    expect(await sent(failed)).toEqual(['opened', 'readLesson', 'readLesson']);
    const empty = await open('unitLessons', {
      lesson: ['Extras', 'Empty so far'],
    });
    await empty.getByText('There are no slides in this lesson yet.').waitFor();
    const gone = await open('unitLessons', {
      lesson: ['Extras', 'Old field notes'],
    });
    expect(await gone.locator('.viewer').innerText()).toMatch(
      /No longer on Ed[\s\S]*At nine\./,
    );
    expect(
      await gone
        .locator('.viewer')
        .getByRole('link', { name: /^Open on Ed/ })
        .count(),
    ).toBe(0);
    expect(await sent(gone)).toEqual(['opened']);
  });

  const QUIZ = 'unit/moodle:1/lesson';
  const ON_ED = 'https://edstem.org/au/courses/901/lessons';

  test('a finished quiz shows its questions, the own answers, and what was right where Ed says so', async ({
    open,
  }) => {
    const page = await open('unitQuiz', { at: `${QUIZ}/551/51` });
    const viewer = page.locator('.viewer');
    // What stands above the questions comes first, and when they were read.
    expect(await viewer.innerText()).toMatch(
      /Read yesterday 21:14[\s\S]*Think of the last field trip/,
    );
    const questions = viewer.locator('.questions > li');
    const words = (await questions.allInnerTexts()).map((all) =>
      all.replace(/\s+/g, ' ').trim(),
    );
    expect(words).toHaveLength(4);
    expect(words[0]).toContain('At flood tide Your answer At ebb tide Correct');
    expect(words[1]).toMatch(
      /Rain Your answer Spray Your answer Groundwater\S* Not correct$/,
    );
    // Ed does not say whether this was right.
    expect(words[2]).toBe('An estuary is always salty. True False Your answer');
    expect(words[3]).toMatch(
      /^A question that Unidock cannot show\. Opens on Ed.* Answered$/,
    );
    expect(await viewer.getByRole('link', { name: /^Answer/ }).count()).toBe(0);
    expect(await sent(page)).toEqual(['opened']);
  });

  test('an open quiz says what is not answered and leads to Ed for it', async ({
    open,
  }) => {
    const page = await open('unitQuiz', { at: `${QUIZ}/551/52` });
    const viewer = page.locator('.viewer');
    const words = await viewer.locator('.questions > li').allInnerTexts();
    expect(words.map((all) => all.includes('Not answered yet'))).toEqual([
      false,
      true,
      true,
    ]);
    const way = viewer.getByRole('link', { name: /^Answer on Ed/ });
    expect(await way.getAttribute('href')).toBe(`${ON_ED}/551/slides/52`);
    // Nothing in it can be pressed as an answer.
    expect(await viewer.locator('.questions :is(button, input)').count()).toBe(
      0,
    );
  });

  test('a quiz that is not read, failed, on its way, empty, limited or gone says so', async ({
    open,
  }) => {
    const says = async (screen: ScreenName, at: string) => {
      const page = await open(screen, { at: `${QUIZ}/${at}` });
      return { page, viewer: page.locator('.viewer') };
    };
    const { page, viewer } = await says('unitQuiz', '551/53');
    await viewer.getByText('These questions have not been read yet.').waitFor();
    await button(page, 'Read it now').press('Enter');
    expect(await sent(page)).toEqual(['opened', 'readLesson']);
    const failed = await says('unitQuizFault', '551/53');
    await button(failed.page, 'Read it now').click();
    await failed.viewer
      .getByText('These questions could not be read.')
      .waitFor();
    await button(failed.page, 'Try again').waitFor();
    const slow = await says('unitQuizReading', '551/53');
    await button(slow.page, 'Read it now').click();
    await slow.viewer.locator('[aria-busy=true]').waitFor();
    const empty = await says('unitQuiz', '551/54');
    expect(await empty.viewer.innerText()).toContain(
      'There are no questions in this quiz yet.',
    );
    const limited = await says('unitQuiz', '552/56');
    expect(await limited.viewer.innerText()).toMatch(
      /limited number of attempts[\s\S]*Opens on Ed/,
    );
    expect(
      await limited.viewer.getByRole('button', { name: /Read/ }).count(),
    ).toBe(0);
    const gone = await says('unitQuiz', '553/57');
    expect(await gone.viewer.innerText()).toMatch(
      /No longer on Ed[\s\S]*A question that Unidock cannot show/,
    );
    expect(await gone.viewer.getByRole('link', { name: /on Ed/ }).count()).toBe(
      0,
    );
  });

  test('a code task shows what came of the last submission, with its feedback', async ({
    open,
  }) => {
    const page = await open('unitTask', { at: `${QUIZ}/561/61` });
    const viewer = page.locator('.viewer');
    expect(await viewer.innerText()).toMatch(
      /Read yesterday 21:14[\s\S]*adds up one frame[\s\S]*Your last submission\s+Passed\s+5 of 5 tests passed\s+Submitted yesterday 21:14\s+Feedback\s+Mark: 9\s+Good, and clear\.[\s\S]*There is more feedback on Ed\./,
    );
    const way = viewer.getByRole('link', { name: /^Open the code on Ed/ });
    expect(await way.getAttribute('href')).toBe(`${ON_ED}/561/slides/61`);
    expect(await sent(page)).toEqual(['opened']);
    const next = async (title: string, words: RegExp) => {
      await button(page, 'Next').click();
      await onSlide(page, title);
      const all = await viewer.innerText();
      expect(all).toMatch(words);
      expect(all).toContain('Open the code on Ed');
      return all;
    };
    const failed = await next(
      'Find the largest',
      /Not passed\s+2 of 5 tests passed/,
    );
    expect(failed).not.toContain('Feedback');
    expect(await next('Sort the frames', /Ed is still testing it/)).not.toMatch(
      /\d tests/,
    );
    expect(
      await next('Draw the shoreline', /Nothing submitted yet\./),
    ).not.toContain('Submitted ');
    await next('Not read', /Your result has not been read yet\./);
    await next('Broken', /Ed could not test it/);
    await next(
      'Handed in by hand',
      /Submitted\s+Submitted yesterday 21:14\s+Feedback\s+See me/,
    );
    await next('Too many tries', /Submitted, but not tested/);
  });

  test('a result that is not read, failed, on its way, limited or gone says so', async ({
    open,
  }) => {
    const says = async (screen: ScreenName, at: string) => {
      const page = await open(screen, { at: `${QUIZ}/${at}` });
      return { page, viewer: page.locator('.viewer') };
    };
    const { page } = await says('unitTask', '561/65');
    await button(page, 'Read it now').press('Enter');
    expect(await sent(page)).toEqual(['opened', 'readLesson']);
    const failed = await says('unitTaskFault', '561/65');
    await button(failed.page, 'Read it now').click();
    await failed.viewer.getByText('Your result could not be read.').waitFor();
    await button(failed.page, 'Try again').waitFor();
    const slow = await says('unitTaskReading', '561/65');
    await button(slow.page, 'Read it now').click();
    await slow.viewer.locator('[aria-busy=true]').waitFor();
    const limited = await says('unitTask', '562/69');
    expect(await limited.viewer.innerText()).toMatch(
      /limited number of attempts[\s\S]*Open the code on Ed/,
    );
    expect(
      await limited.viewer.getByRole('button', { name: /Read/ }).count(),
    ).toBe(0);
    const gone = await says('unitTask', '563/70');
    expect(await gone.viewer.innerText()).toMatch(
      /No longer on Ed[\s\S]*How it went is on Ed/,
    );
    expect(await gone.viewer.getByRole('link', { name: /on Ed/ }).count()).toBe(
      0,
    );
  });

  test('the PDF of a slide that is not there says so, and is forgotten once it is left', async ({
    open,
  }) => {
    const page = await open('unitLessons', { lesson: [IN_WEEK, LESSON] });
    await becomes(page, 'refused');
    const slides = page.locator('.slides');
    await slides.getByRole('button', { name: /Field sheet/ }).click();
    await page.getByText('Ed did not give this file.').waitFor();
    await becomes(page, 'elsewhere');
    await button(page, 'Try again').click();
    await page.getByText('It opens on Ed.').waitFor();
    await becomes(page, 'pdf');
    await button(page, 'Try again').click();
    await page.locator('.viewer iframe').waitFor();
    await button(page, 'Next').click();
    await onSlide(page, 'What to count');
    expect(await page.locator('iframe').count()).toBe(0);
    await button(page, 'Previous').click();
    await page.locator('.viewer iframe').waitFor();
    expect(await sent(page)).toEqual([
      'opened',
      'readLesson',
      ...Array(4).fill('openSlide'),
    ]);
  });

  test('one PDF after another is fetched anew, never shown under the name of the next', async ({
    open,
  }) => {
    const page = await open('unitLessons', {
      lesson: ['Lessons on Ed', 'Welcome'],
    });
    await page.locator('.viewer iframe').waitFor();
    await becomes(page, 'other');
    await button(page, 'Next').click();
    await page.getByText('Unidock shows PDF files only').waitFor();
    expect(await focused(page)).toBe('Map of the pier');
    expect(await page.locator('.viewer iframe').count()).toBe(0);
  });

  test('an open lesson has its own address: a reload and the way back in the browser stay in it', async ({
    open,
  }) => {
    const page = await open('unitLessons', { lesson: [IN_WEEK, LESSON] });
    const viewer = page.locator('.viewer');
    await viewer.getByText('Slide 4 of 7').waitFor();
    const at = () => page.evaluate(() => location.hash);
    expect(await at()).toMatch(/^#unit\/moodle:1\/lesson\/\d+$/);
    await button(page, 'Next').click();
    await viewer.getByText('Slide 5 of 7').waitFor();
    expect(await at()).toMatch(/^#unit\/moodle:1\/lesson\/\d+\/\d+$/);
    await page.reload();
    await viewer.getByText('Slide 5 of 7').waitFor();
    // Only a press reads anew.
    expect(await sent(page)).toEqual(['opened']);
    await parts(page).getByRole('link', { name: 'Deadlines' }).click();
    await viewer.waitFor({ state: 'detached' });
    await page.goBack();
    await viewer.getByText('Slide 5 of 7').waitFor();
    // Slides are no steps of their own: one step back leaves the lesson.
    await page.goBack();
    await page.locator('.week-items h2').waitFor();
    expect(await page.locator('.week-items h2').innerText()).toBe(IN_WEEK);
    await focusOn(page, LESSON);
  });

  test('an address of another lesson, slide or unit never shows a wrong one', async ({
    open,
  }) => {
    const page = await open('unitLessons', { lesson: [IN_WEEK, LESSON] });
    const viewer = page.locator('.viewer');
    const go = (to: string) =>
      page.evaluate((hash) => {
        location.hash = hash;
      }, to);
    await viewer.getByText('Slide 4 of 7').waitFor();
    const here = await page.evaluate(() => location.hash);
    // One that is not there opens where a press would.
    await go(`${here}/999999`);
    await page.waitForTimeout(100);
    expect(await viewer.innerText()).toContain('Slide 4 of 7');
    await go('#unit/moodle:1/lesson/502');
    await viewer.getByRole('heading', { name: 'Practice test' }).waitFor();
    expect(await sent(page)).toEqual(['opened', 'readLesson']);
    await go(here);
    await viewer.getByText('Slide 4 of 7').waitFor();
    // From one lesson straight to another, each opens at its own slide.
    const other = await open('unitLessons', {
      lesson: ['Lessons on Ed', 'Welcome'],
    });
    await other
      .locator('.viewer')
      .getByText(/^Slide 1 of/)
      .waitFor();
    await other.evaluate((hash) => {
      location.hash = hash;
    }, here);
    await other.locator('.viewer').getByText('Slide 4 of 7').waitFor();
    for (const nowhere of ['lesson/999999', 'lesson']) {
      await go(`#unit/moodle:1/${nowhere}`);
      await page.locator('.week-items h2').waitFor();
      expect(await viewer.count()).toBe(0);
      await go(here);
      await viewer.waitFor();
    }
  });

  test('"Materials" leads from an open lesson back to the weeks', async ({
    open,
  }) => {
    const page = await open('unitLessons', { lesson: [IN_WEEK, LESSON] });
    await page.locator('.viewer').waitFor();
    await parts(page).getByRole('link', { name: 'Materials' }).click();
    await items(page).first().waitFor({ timeout: 5000 });
    expect(await page.locator('.viewer').count()).toBe(0);
  });

  test('with the network off a saved lesson still opens, and its files say why not', async ({
    open,
  }) => {
    const page = await open('unitLessons');
    await page.context().setOffline(true);
    await page.getByRole('link', { name: LESSON }).click();
    await page.getByText('Count from the top left').waitFor();
    await button(page, 'Previous').click();
    await page.locator('.viewer').getByText('Needs a connection').waitFor();
    expect(await sent(page)).toEqual(['opened']);
  });

  test('lessons that were not read for a while say so, and each by name', async ({
    open,
  }) => {
    const page = await open('unitLessonsOld');
    const main = page.locator('main');
    expect(await main.innerText()).toContain(
      'The lessons on Ed could not be read lately. They are shown as they were yesterday 21:14.',
    );
    const banner = main.locator('.banner', { hasText: '1 item could not' });
    const link = banner.getByRole('link', { name: /^How to measure/ });
    expect(await link.getAttribute('href')).toBe(
      'https://edstem.org/au/courses/901/lessons/504',
    );
  });

  test('a unit that is only on Ed shows its modules, or that there are no lessons', async ({
    open,
  }) => {
    const page = await open('unitEdLessons');
    expect(
      await page.locator('.week-list button > span').allTextContents(),
    ).toEqual(['First steps', 'Extras']);
    // On the first module with something left to do.
    expect(await page.locator('.week-items h2').innerText()).toBe('Extras');
    expect(await page.locator('main .banner').count()).toBe(0);
    const none = await open('unitNoLessons');
    expect(await none.locator('main').innerText()).toContain(
      'This unit is only on Ed. There are no lessons on Ed yet.',
    );
  });

  test('a unit that is only on Ed says so in each part', async ({ open }) => {
    const page = await open('unitOnlyOnEd');
    const main = page.locator('main');
    expect(await main.innerText()).toContain(
      'This unit is only on Ed. Its lessons on Ed have not been read yet.',
    );
    expect(await main.innerText()).not.toMatch(/Moodle/);
    await parts(page).getByRole('link', { name: 'Deadlines' }).click();
    await page.getByText('Not read yet').waitFor();
    await parts(page).getByRole('link', { name: 'Announcements' }).click();
    await page.getByRole('heading', { name: 'Tutors wanted' }).waitFor();
  });

  test('without a network only words are left of the links', async ({
    open,
  }) => {
    const page = await open('unitCompleted');
    await page.context().setOffline(true);
    await page.getByText('Needs a connection').first().waitFor();
    expect(await page.locator('main a[target]').count()).toBe(0);
    expect(await lines(page)).toHaveLength(12);
    expect(await button(page, 'Sync now').last().isDisabled()).toBe(true);
    // It moves without one.
    await button(page, 'Move back').click();
    await button(page, 'Move to Completed').waitFor();
  });

  test('a completed unit says when it was read, and is read alone on a press', async ({
    open,
  }) => {
    const page = await open('unitCompleted');
    const main = page.locator('main');
    expect(await main.innerText()).toContain(
      'Completed, updated 09:38. It no longer updates by itself.',
    );
    expect(await main.locator('.nearest').count()).toBe(0);
    await main.getByRole('button', { name: 'Sync now' }).press('Enter');
    await page.getByText('ABC1001 is up to date').waitFor();
    expect(await sent(page)).toEqual(['opened', 'syncUnit']);
    expect(await focused(page)).toBe('Sync now');
  });

  test('moved, it changes its group, and the title has the focus', async ({
    open,
  }) => {
    const page = await open('unit');
    await button(page, 'Move to Completed').press('Enter');
    await page.getByText('It no longer updates by itself.').waitFor();
    expect(await focused(page)).toContain('ABC1001');
    const menu = page.getByRole('navigation', { name: 'Main' });
    expect(await menu.innerText()).not.toContain('ABC1001');
    await page.getByRole('link', { name: 'Manage units' }).click();
    await page.getByRole('link', { name: /^ABC1001/ }).click();
    await button(page, 'Move back').press('Enter');
    await button(page, 'Move to Completed').waitFor();
  });

  test('a press that failed is said, and all stays', async ({ open }) => {
    const page = await open('unitFault');
    await page
      .locator('main')
      .getByRole('button', { name: 'Sync now' })
      .click();
    await page.getByText('ABC1001 could not be read completely').waitFor();
    expect(await lines(page)).toHaveLength(12);
    await button(page, 'Move back').click();
    await page.getByText('ABC1001 could not be moved').waitFor();
    expect(await button(page, 'Move back').count()).toBe(1);
  });

  test('an address of no unit leads to all units, and another account sees none', async ({
    open,
  }) => {
    const page = await open('unit', { at: 'unit/moodle:77' });
    expect(await page.locator('h1').innerText()).toBe('Manage units');
    const other = await open('otherAccount', { at: 'unit/moodle:1' });
    expect(await other.locator('main').innerText()).not.toContain('ABC1001');
  });

  test('in one column a chosen week is brought into view', async ({ open }) => {
    const page = await open('unit', { width: 640, height: 720 });
    await weeks(page).filter({ hasText: 'Week 9' }).click();
    expect(await focused(page)).toBe('Week 9');
  });
});

describe.concurrent('Settings', () => {
  const chosen = (page: Page) =>
    page.locator('.choice [aria-pressed=true]').allInnerTexts();

  test('one press turns all of Unidock into 简体中文, and one back', async ({
    open,
  }) => {
    const page = await open('settings');
    expect(await chosen(page)).toEqual(['English']);
    await button(page, '简体中文').focus();
    await page.keyboard.press('Enter');
    await page.locator('h1', { hasText: '设置' }).waitFor();
    expect(await page.title()).toBe('设置 · Unidock');
    expect(await page.locator('html').getAttribute('lang')).toBe('zh-CN');
    expect(await chosen(page)).toEqual(['简体中文']);
    expect(await focused(page)).toBe('简体中文');
    // Nothing of Unidock's own stays behind but the names, on any page.
    for (const to of ['设置', '截止日期', '公告', '管理单元']) {
      await page.getByRole('link', { name: to, exact: true }).click();
      await page.waitForFunction(
        (name) => document.title === `${name} · Unidock`,
        to,
      );
      const units = await page.locator('.side li').allInnerTexts();
      const side = await page.locator('.side').innerText();
      // The names of the units are not Unidock's own.
      expect(
        units.reduce((left, unit) => left.replace(unit, ''), side),
      ).not.toMatch(/(?!Moodle|Ed)\b[A-Za-z]{2,}/);
    }
    // Titles from Moodle and Ed stay as they are.
    await page.getByRole('link', { name: '截止日期', exact: true }).click();
    await button(page, /Flood map report/).waitFor({ timeout: 5000 });

    await page.getByRole('link', { name: '设置', exact: true }).click();
    await button(page, 'English').click();
    await page.locator('h1', { hasText: 'Settings' }).waitFor();
    expect(await chosen(page)).toEqual(['English']);
  });

  test('each language is told as what it is', async ({ open }) => {
    const page = await open('settings');
    expect(await button(page, 'English').getAttribute('lang')).toBe('en');
    expect(await button(page, '简体中文').getAttribute('lang')).toBe('zh-CN');
  });

  test('a choice that could not be saved changes nothing, and it is said', async ({
    open,
  }) => {
    const page = await open('fault', { at: 'settings' });
    await button(page, '简体中文').click();
    expect(
      await page.getByText('Your choice could not be saved.').isVisible(),
    ).toBe(true);
    expect(await chosen(page)).toEqual(['English']);
  });

  test.for(['otherAccount', 'signInFirst', 'neverRead', 'loading'] as const)(
    '%s: the language can still be chosen',
    async (name, { open }) => {
      const page = await open(name, { at: 'settings' });
      await button(page, '简体中文').click();
      await page.locator('h1', { hasText: '设置' }).waitFor();
    },
  );
});

describe.concurrent('Announcements', () => {
  const reader = (page: Page) => page.locator('.reader');
  const notices = (page: Page) => page.locator('.notice');

  test('the newest is open, with its unit, its source and its state', async ({
    open,
  }) => {
    const page = await open('news');
    expect(await page.title()).toBe('Announcements · Unidock');
    expect(await page.locator('h1').innerText()).toBe('Announcements');
    const lines = await notices(page).allInnerTexts();
    expect(lines.slice(0, 3).map((line) => line.split('\n'))).toEqual([
      ['Boats leave an hour early', 'Unread, Ed, 08:15', 'ABC1001'],
      ['Lab room changed', 'Unread, Moodle, 16:20', 'ABC1002'],
      ['Guest lecture on Thursday', 'Ed, 09:00', 'ABC1003'],
    ]);
    expect(lines[3]).toContain('Ed, Fri 2 Oct 10:45');
    expect(await page.locator('.notices h2').innerText()).toBe('2 unread');
    expect(await page.locator('.notices h3').allInnerTexts()).toEqual([
      'Today',
      'Yesterday',
      'Monday 12 October',
      'October 2026',
      'November 2025',
    ]);
    expect(lines[4]).toContain('No title');
    // A closed letter for unread, an open one for read: only the closed one
    // has colour.
    expect(
      await notices(page).evaluateAll((all) =>
        all.map((one) => one.querySelectorAll('.icon .paint.letter').length),
      ),
    ).toEqual([1, 1, 0, 0, 0]);
    expect(await page.locator('.notice > .icon > svg').count()).toBe(5);
    const text = await reader(page).innerText();
    expect(text).toContain('Ed, ABC1001 Coastal Biology');
    expect(text).toContain('Posted Today, Wed 14 Oct, 08:15. Unread');
    expect(
      await reader(page)
        .getByRole('link', { name: 'Open on Ed' })
        .getAttribute('href'),
    ).toBe('https://edstem.org/au/courses/901/discussion/1');
  });

  test('opening one shows it and marks nothing', async ({ open }) => {
    const page = await open('news');
    await notices(page).nth(1).focus();
    await page.keyboard.press('Enter');
    expect(await reader(page).locator('h2').innerText()).toBe(
      'Lab room changed',
    );
    expect(await focused(page)).toContain('Lab room changed');
    expect(await notices(page).nth(1).getAttribute('aria-current')).toBe(
      'true',
    );
    expect(await notices(page).nth(1).innerText()).toContain('Unread');
    expect(await reader(page).innerText()).toContain('Unread');
    const sent = await page.evaluate(
      () => (window as unknown as { sent: string[] }).sent,
    );
    expect(new Set(sent)).toEqual(new Set(['opened']));
    await notices(page).nth(3).click();
    expect(await reader(page).innerText()).toContain('No longer on Ed');
  });

  test('every part of a text is shown, or named with the way to it', async ({
    open,
  }) => {
    const page = await open('news');
    const text = page.locator('.text');
    const words = await text.innerText();
    for (const [name, way] of [
      ['Tides.pdf', 'Opens on Ed'],
      ['Video', 'Opens on Ed'],
      ['Small web page', 'Opens on Ed'],
      ['Poll', 'Opens on Ed'],
      ['A part that cannot be shown here', 'Opens on Ed'],
      ['A boat', 'pictures.example.com'],
    ])
      expect(words).toContain(`${name} ${way}`);
    const pictures = text.locator('img:not([src$=missing])');
    expect(
      await pictures.evaluateAll((all) =>
        all.map((one) => [
          (one as HTMLImageElement).alt,
          new URL((one as HTMLImageElement).src).host,
        ]),
      ),
    ).toEqual([
      ['A map of the bay', 'static.au.edusercontent.com'],
      ['Picture', 'static.au.edusercontent.com'],
    ]);
    const links = await text
      .locator('a')
      .evaluateAll((all) =>
        all.map((one) => (one as HTMLAnchorElement).href).slice(0, 3),
      );
    expect(links).toEqual([
      'https://example.com/tides',
      'https://edstem.org/au/courses/901/discussion/1#1',
      'mailto:nobody@example.com',
    ]);
    expect(await text.locator('ol').getAttribute('start')).toBe('3');
    expect(await pictures.first().getAttribute('width')).toBe('2000');
  });

  test('Moodle shows its pictures and files, and nothing else is fetched', async ({
    open,
  }) => {
    const page = await open('news');
    const place = 'https://d25zr1xy094zys.cloudfront.net/1/2/made-up?x=1';
    const asked = await moodleSendsPicturesTo(page, place);
    await notices(page).nth(1).click();
    const text = page.locator('.text');
    await text.getByText('Rooms.pdf').waitFor();
    expect(await text.innerText()).toContain('Rooms.pdf Opens on Moodle');
    expect(await text.innerText()).toContain('No file learning.monash.edu');
    // An emoji pasted as a picture is shown as the emoji, in its own line.
    expect(await text.locator('h3').innerText()).toBe('💬 Ask us');
    expect(
      (await text.locator('li').allInnerTexts()).map((one) =>
        one.replace('(opens in a new tab)', '').trim(),
      ),
    ).toEqual(['🏫 Room 5', '👩🏽‍💻 Online', 'Plan 1 Opens on Moodle']);
    const picture = text.locator('img');
    expect(await picture.count()).toBe(1);
    expect(await picture.getAttribute('alt')).toBe('The way there');
    await pictureShown(page);
    expect(asked).toEqual([MOODLE_PICTURE, place]);
    expect(
      await reader(page)
        .getByRole('link', { name: 'Open on Moodle' })
        .getAttribute('href'),
    ).toBe('https://learning.monash.edu/mod/forum/discuss.php?d=2');
  });

  test('a picture that does not come is named, with the way to it', async ({
    open,
  }) => {
    const page = await open('news');
    // Moodle keeps its pictures somewhere else one day.
    const place = 'https://elsewhere.cloudfront.net/made-up';
    const asked = await moodleSendsPicturesTo(page, place);
    await notices(page).nth(1).click();
    const text = page.locator('.text');
    const way = text.locator('p', { hasText: 'The way there' }).last();
    await way.waitFor({ timeout: 5000 });
    expect(await text.locator('img').count()).toBe(0);
    expect(await way.innerText()).toContain('The way there Opens on Moodle');
    const link = way.getByRole('link');
    expect(await link.getAttribute('href')).toBe(
      'https://learning.monash.edu/mod/forum/discuss.php?d=2',
    );
    expect(await link.getAttribute('target')).toBe('_blank');
    expect(await link.getAttribute('rel')).toBe('noreferrer');
    expect(asked).toEqual([MOODLE_PICTURE]);
  });

  test('a link around a picture that does not come keeps its name', async ({
    open,
  }) => {
    const page = await open('news');
    const way = page.locator('.text').getByRole('link', { name: 'The plan' });
    await way.getByText('The plan').waitFor({ timeout: 5000 });
    expect(await way.getAttribute('href')).toBe('https://example.com/plan');
    expect(await page.locator('.text a a').count()).toBe(0);
    expect(await findings(page)).toEqual([]);
  });

  test('a picture missed without a network comes with it', async ({ open }) => {
    const page = await open('news');
    const place = 'https://d25zr1xy094zys.cloudfront.net/made-up';
    const text = page.locator('.text');
    const network = async (on: boolean) => {
      await page.context().setOffline(!on);
      await page.evaluate(
        (name) => dispatchEvent(new Event(name)),
        on ? 'online' : 'offline',
      );
    };
    await network(false);
    await notices(page).nth(1).click();
    await text
      .getByText('The way there Opens on Moodle')
      .waitFor({ timeout: 5000 });
    expect(await text.getByRole('link').count()).toBe(0);
    await moodleSendsPicturesTo(page, place);
    await network(true);
    await pictureShown(page);
    expect(await text.innerText()).not.toContain('The way there');
  });

  test('filters by source, unit and unread, by keyboard', async ({ open }) => {
    const page = await open('news');
    const titles = () => page.locator('.notice b').allInnerTexts();
    const heading = () => page.locator('.notices h2').innerText();
    await button(page, 'Unread only').focus();
    await page.keyboard.press('Enter');
    expect(await titles()).toEqual([
      'Boats leave an hour early',
      'Lab room changed',
    ]);
    // The focus stays on the filter.
    expect(await focused(page)).toContain('Unread only');
    await page
      .getByRole('group', { name: 'Source', exact: true })
      .getByText('Moodle', { exact: true })
      .click();
    expect(await titles()).toEqual(['Lab room changed']);
    expect(await reader(page).locator('h2').innerText()).toBe(
      'Lab room changed',
    );
    await button(page, 'All units').click();
    expect(await card(page).innerText()).toMatch(
      /All\s+Every unit\s+5[\s\S]*ABC1001\s+Coastal Biology\s+2/,
    );
    await card(page).getByText('ABC1003').click();
    expect(await card(page).count()).toBe(0);
    expect(await page.locator('.notices').innerText()).toContain(
      'Nothing unread here',
    );
    await button(page, 'Unread only').click();
    expect(await page.locator('.notices').innerText()).toContain(
      'No announcements here',
    );
    await button(page, 'Moodle and Ed').click();
    expect(await titles()).toEqual(['Guest lecture on Thursday']);
    expect(await heading()).toBe('All read');
    await page.locator('.filter > button').click();
    await card(page).getByText('Every unit').click();
    expect(await titles()).toHaveLength(5);
  });

  test('a forum Unidock does not open is named, with the way to it', async ({
    open,
  }) => {
    const page = await open('newsPartly');
    const line = page.locator('.banner', { hasText: 'Only on Moodle:' });
    expect(
      await line
        .locator('a')
        .evaluateAll((all) =>
          all.map((one) => [one.textContent, (one as HTMLAnchorElement).href]),
        ),
    ).toEqual([
      [
        'ABC1005 Unit news (opens in a new tab)',
        'https://learning.monash.edu/mod/forum/view.php?id=5',
      ],
      [
        'ABC1006 Forums (opens in a new tab)',
        'https://learning.monash.edu/mod/forum/index.php?id=6',
      ],
    ]);
  });

  test('trouble with Moodle’s announcements has one line, and the deadlines stay', async ({
    open,
  }) => {
    const page = await open('newsFailed');
    const banners = page.locator('.banner');
    expect(await banners.count()).toBe(1);
    const words = await banners.innerText();
    expect(words).toContain('The announcements of 1 unit could not be read:');
    expect(words).toContain('ABC1003');
    expect(words).toContain('Showing data from 07:30.');
    expect(await notices(page).count()).toBe(5);
    // Where no unit is named, the line speaks of all of Moodle.
    await page.getByRole('link', { name: 'Deadlines' }).click();
    await page.getByText('Weekly quiz 10').first().waitFor();
    expect(await banners.innerText()).toContain(
      'Moodle announcements can’t be read right now. Showing data from 07:30.',
    );
    expect(await button(page, 'Try again').count()).toBe(1);
    expect(await page.getByText('Weekly quiz 10').count()).toBeGreaterThan(0);
  });

  test('hostile text runs nothing, loads nothing and covers nothing', async ({
    open,
  }) => {
    const page = await open('newsHostile');
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await page.getByRole('link', { name: 'Deadlines' }).click();
    await page.getByRole('link', { name: 'Announcements' }).click();
    const text = page.locator('.text');
    await text.waitFor();
    for (const words of ['press me', 'and me', 'Last words'])
      await text.getByText(words).click();
    await page.waitForTimeout(200);
    expect(
      await page.evaluate(() => (window as { hacked?: number }).hacked),
    ).toBeUndefined();
    expect(asked).toEqual([]);
    expect(page.url()).toContain('#announcements');
    // Held by the cleaning itself, not only by the page's content policy.
    const left = await text.evaluate((place) =>
      [...place.querySelectorAll('*')].flatMap((element) => [
        element.localName,
        ...[...element.attributes].map(
          ({ name, value }) =>
            `${name}=${name === 'href' ? value.split(':')[0] : value}`,
        ),
      ]),
    );
    expect(new Set(left)).toEqual(
      new Set([
        'p',
        'small',
        'a',
        'span',
        'href=https',
        'target=_blank',
        'rel=noreferrer',
        'class=unseen',
      ]),
    );
    expect(await text.innerText()).toContain('Words stay');
    expect(await text.innerText()).toContain('A frame Opens on Ed');
    // A title is words, never HTML.
    expect(await reader(page).locator('h2').innerText()).toBe('<img src=x>');
  });

  test('a long list grows on request, and a long text scrolls by keyboard', async ({
    open,
  }) => {
    const page = await open('newsMany');
    expect(await notices(page).count()).toBe(25);
    await button(page, 'Show 25 more').press('Enter');
    expect(await notices(page).count()).toBe(50);
    expect(await focused(page)).toContain('Weekly note 35');
    await button(page, 'Show 10 more').press('Enter');
    expect(await notices(page).count()).toBe(60);
    expect(await page.locator('.notices .more').count()).toBe(0);
    const scroll = page.locator('.scroll');
    await scroll.focus();
    await page.keyboard.press('End');
    await page.waitForFunction(
      () => (document.querySelector('.scroll')?.scrollTop ?? 0) > 200,
    );
    // The next one starts at its beginning.
    await notices(page).nth(1).click();
    expect(await scroll.evaluate((element) => element.scrollTop)).toBe(0);
  });

  test('in one column the opened one is brought into view', async ({
    open,
  }) => {
    const page = await open('newsMany', { width: 640, height: 720 });
    await notices(page).nth(20).click();
    expect(await focused(page)).toBe('Weekly note 40');
    expect(await page.locator('.reader h2').isVisible()).toBe(true);
  });

  test('nothing read is never shown as nothing there', async ({ open }) => {
    const words = async (name: ScreenName) =>
      (await open(name)).locator('main').innerText();
    expect(await words('newsNotRead')).toContain('Not read yet');
    expect(await words('newsPartly')).toContain(
      'Not read yet: ABC1001, ABC1004',
    );
    expect(await words('newsEmpty')).toContain('No announcements yet');
    expect(await words('newsUnread')).toContain(
      'The announcements of 2 units could not be read:',
    );
  });

  test('a unit that could not be read has its way to Moodle', async ({
    open,
  }) => {
    const failed = await open('newsUnread');
    expect(
      await failed
        .locator('main')
        .getByRole('link', { name: 'ABC1006' })
        .getAttribute('href'),
    ).toBe('https://learning.monash.edu/course/view.php?id=6');
  });

  test('what is still loading is never shown as nothing there', async ({
    open,
  }) => {
    for (const [name, site] of [
      ['newsEdLoading', 'Ed'],
      ['newsMoodleLoading', 'Moodle'],
    ] as const)
      expect(await (await open(name)).locator('main').innerText()).toContain(
        `${site} is still loading. Its announcements are not on this page yet.`,
      );
    const loading = await open('newsLoading');
    expect(await loading.locator('main [aria-busy=true]').count()).toBe(1);
    expect(await loading.locator('main').innerText()).not.toContain('No ann');
  });

  test('signed out, or with another account, there is no list', async ({
    open,
  }) => {
    const signIn = await open('newsSignInFirst');
    expect(await signIn.locator('main').innerText()).toContain(
      'Sign in to Moodle',
    );
    expect(await signIn.locator('.notices').count()).toBe(0);
    const other = await open('otherAccount', { at: 'announcements' });
    expect(await other.locator('.notices').count()).toBe(0);
  });

  test('without a network only words are left of the links', async ({
    open,
  }) => {
    const page = await open('news');
    await page.context().setOffline(true);
    await page.evaluate(() => dispatchEvent(new Event('offline')));
    await expect.poll(() => page.locator('main a[href]').count()).toBe(0);
    expect(await page.locator('.text').innerText()).toContain('the tide table');
    // As plain words, which nobody takes for a link.
    const word = page.locator('.text a').first();
    expect(
      await word.evaluate((one) => {
        const { color, textDecorationLine } = getComputedStyle(one);
        const around = getComputedStyle(one.parentElement as Element);
        return [color === around.color, textDecorationLine];
      }),
    ).toEqual([true, 'none']);
  });
});

describe.concurrent('dates of lessons on Ed (P-32)', () => {
  const cardOf = async (page: Page, name: string) => {
    await page.locator('main').getByRole('button', { name }).first().click();
    return card(page);
  };

  test('they stand among those of Moodle, each with how it stands on Ed', async ({
    open,
  }) => {
    const page = await open('edDates');
    const main = await page.locator('main').innerText();
    for (const name of [
      'Reading the tide chart',
      'Sand or silt?',
      'Shoreline test',
      'Moved lesson',
      'Odd date',
      'Closed early',
      'Taken away',
      'Not out yet',
      'Your first session',
      'Lab notebook 3',
    ])
      expect(main).toContain(name);
    // Without a date, and never one: it is no deadline.
    expect(main).not.toContain('Notes for tutors');
    const says = async (name: string) => {
      const words = await (await cardOf(page, name)).innerText();
      await page.keyboard.press('Escape');
      return words;
    };
    expect(await says('Reading the tide chart')).toMatch(
      /1 of 2 slides done.*Not done, as far as Ed shows.*Open the lesson.*Open on Ed/s,
    );
    expect(await says('Sand or silt?')).toMatch(/Closes Mon 19 Oct, 17:00/);
    expect(await says('Closed early')).toMatch(
      /Overdue, closed Mon 12 Oct, 17:00/,
    );
    const timed = await says('Shoreline test');
    expect(timed).toMatch(/45 minutes.*Start on Ed/s);
    expect(timed).not.toContain('Open the lesson');
    expect(await says('Moved lesson')).toMatch(/changed from/);
    expect(await says('Odd date')).toMatch(
      /Check the date on Ed\. Date could not be read/,
    );
    expect(await says('Taken away')).toMatch(/No longer on Ed.*Mark done/s);
    for (const name of ['Reading the tide chart', 'Closed early', 'Odd date'])
      expect(await says(name)).not.toContain('Mark done');
  });

  test('a lesson opens inside Unidock, by keyboard', async ({ open }) => {
    const page = await open('edDates');
    const shown = await cardOf(page, 'Reading the tide chart');
    await shown.getByRole('link', { name: 'Open the lesson' }).press('Enter');
    // On the first slide that is not done.
    await page.getByRole('heading', { name: 'Try it' }).waitFor();
    expect(new URL(page.url()).hash).toMatch(/^#unit\/moodle:1\/lesson\/521/);
  });

  test('one that is gone, or lost its date, is marked done there, and opened again', async ({
    open,
  }) => {
    const page = await open('edDates');
    const shown = await cardOf(page, 'Taken away');
    await shown.getByRole('button', { name: 'Mark done' }).press('Enter');
    const row = page.locator('details[open] li', { hasText: 'Taken away' });
    await row.getByText('Marked done in Unidock').waitFor();
    await row.getByRole('button', { name: /^Undo/ }).press('Enter');
    await page.locator('.trouble b', { hasText: 'Taken away' }).waitFor();
    // Without a date it has its button in the list of those.
    await page
      .locator('summary', { hasText: '1 without a date' })
      .press('Enter');
    await button(page, 'Mark done Lost its date').press('Enter');
    const lost = page.locator('details[open] li', { hasText: 'Lost its date' });
    await lost.getByText('Marked done in Unidock').waitFor();
    expect(await focused(page)).toBe('Undo Lost its date');
    await page.keyboard.press('Enter');
    await button(page, 'Mark done Lost its date').waitFor();
    expect(await focused(page)).toBe('Mark done Lost its date');
  });

  test('the filter has a unit that is only on Ed', async ({ open }) => {
    const page = await open('edDates');
    await page.locator('.top').getByRole('button').first().click();
    await card(page)
      .getByRole('button', { name: /ABC10\*\*/ })
      .click();
    const main = page.locator('main');
    await main.getByText('Your first session').first().waitFor();
    expect(await main.innerText()).not.toContain('Lab notebook 3');
  });

  test('Today has them too', async ({ open }) => {
    const page = await open('edDates', { at: 'today' });
    const main = await page.locator('main').innerText();
    for (const name of ['Closed early', 'Odd date', 'Reading the tide chart'])
      expect(main).toContain(name);
    expect(main).toMatch(/Check the date on Ed/);
  });

  test('a list that was not read is named, with the way to it', async ({
    open,
  }) => {
    for (const at of ['deadlines', 'today'] as const) {
      const page = await open('edListUnread', { at });
      const link = page.getByRole('link', {
        name: /^ABC1001 \(there may be more/,
      });
      expect(await link.getAttribute('href')).toBe(
        'https://edstem.org/au/courses/901/lessons',
      );
    }
  });

  test('before Moodle was read those of Ed are shown, and that the others are missing', async ({
    open,
  }) => {
    for (const at of ['deadlines', 'today'] as const) {
      const page = await open('edDatesOnly', { at });
      await page.getByText('Only dates from Ed are here so far').waitFor();
      await page.getByText('Your first session').first().waitFor();
      expect(await page.locator('main').innerText()).toMatch(
        /Sign in to Moodle|Open Moodle/,
      );
      const shown = await cardOf(page, 'Your first session');
      // No unit has a page yet that could open it.
      expect(await shown.innerText()).not.toContain('Open the lesson');
      expect(await shown.innerText()).toContain('Open on Ed');
    }
  });

  test('a unit that is only on Ed has its deadlines on its own page', async ({
    open,
  }) => {
    const page = await open('unitEdDates', { at: 'unit/ed:903/deadlines' });
    await page.getByText('Your first session').first().waitFor();
    expect(await page.locator('main').innerText()).not.toContain(
      'Not read yet',
    );
  });

  test('a lesson without a date is marked done in its unit and counts, and "Undo" takes it back', async ({
    open,
  }) => {
    const page = await open('unitEdDates');
    const row = page.locator('.week-items li', { hasText: 'Notes for tutors' });
    const progress = () => page.locator('.progress').innerText();
    const before = await progress();
    await row.getByRole('button', { name: /^Mark done/ }).press('Enter');
    await row.getByText('Marked done in Unidock').waitFor();
    expect(await focused(page)).toMatch(/^Undo\s*Notes for tutors$/);
    expect(await progress()).not.toBe(before);
    expect(await findings(page)).toEqual([]);
    // One with a date has no button.
    const dated = page.locator('.week-items li', {
      hasText: 'Your first session',
    });
    expect(await dated.getByRole('button').count()).toBe(0);
    await page.keyboard.press('Enter');
    await row.getByRole('button', { name: /^Mark done/ }).waitFor();
    expect(await progress()).toBe(before);
  });
});

describe.concurrent('the videos of a unit', () => {
  const list = (page: Page) =>
    page.getByRole('list', { name: 'Lecture recordings' }).locator('li');
  const sent = (page: Page) =>
    page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  const play = (page: Page) => button(page, /^Play/);
  const inPlayer = (page: Page) =>
    page.waitForFunction(
      () => document.activeElement?.tagName === 'IFRAME',
      undefined,
      { timeout: 5000 },
    );

  test('the lectures stand there, the newest first, and no player is loaded', async ({
    open,
  }) => {
    const page = await open('videos');
    await hideCovers(page);
    expect(await list(page).allInnerTexts()).toEqual([
      expect.stringMatching(/^Lecture 10.*\s+Mon 12 Oct, 09:00, Echo360$/),
      expect.stringMatching(/^Lecture 9/),
      expect.stringMatching(/^Lecture 8.*\s+Mon 6 Oct 2025, 09:00, Echo360$/),
      expect.stringMatching(/^Lecture\s+No date set, Echo360$/),
      expect.stringMatching(/^Lecture 11.*\s+.*No recording yet$/),
    ]);
    // One without a recording is no way to anything.
    expect(await list(page).getByRole('link').count()).toBe(4);
    expect(await page.locator('iframe').count()).toBe(0);
    expect(await sent(page)).toEqual(['opened', 'readRecordings']);
  });

  test('a press on a lecture plays it, and by keyboard the way leads on and back', async ({
    open,
  }) => {
    const page = await open('videos');
    await list(page).getByRole('link').first().press('Enter');
    await inPlayer(page);
    const frame = page.locator('.video iframe');
    expect(await frame.getAttribute('src')).toBe(PLAYER);
    expect(await frame.getAttribute('title')).toBe(
      'Lecture 10: How an estuary fills',
    );
    const original = page.getByRole('link', { name: /^Open on Echo360/ });
    expect(await original.getAttribute('href')).toBe(PLAYER);
    await page.getByRole('link', { name: 'Back to Videos' }).press('Enter');
    await focusOn(page, 'Lecture 10');
    expect(await frame.count()).toBe(0);
    // The browser's own way back to it is no press on the lecture.
    await page.goBack();
    await play(page).waitFor();
    expect(await frame.count()).toBe(0);
    // Playing read nothing, and marked nothing.
    expect(await sent(page)).toEqual(['opened', 'readRecordings']);
  });

  test('an address alone loads nothing: "Play" does', async ({ open }) => {
    const page = await open('videos', { at: LECTURE_AT });
    await play(page).waitFor();
    expect(await page.locator('iframe').count()).toBe(0);
    await play(page).press('Enter');
    await inPlayer(page);
    await page.frameLocator('.video iframe').getByText('Player').waitFor();
  });

  test('"Skip this video" comes before the player and leads behind it', async ({
    open,
  }) => {
    const page = await open('videos', { at: LECTURE_AT });
    await play(page).press('Enter');
    await inPlayer(page);
    const skip = button(page, 'Skip this video');
    await page.getByRole('link', { name: 'Back to Videos' }).focus();
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('Skip this video');
    expect((await skip.boundingBox())?.width).toBeGreaterThan(60);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toMatch(/^Open on Echo360/);
  });

  test('a press that opens another tab plays nothing here', async ({
    open,
  }) => {
    const page = await open('videos');
    await list(page)
      .getByRole('link')
      .first()
      .click({ modifiers: ['Control'] });
    expect(await page.locator('iframe').count()).toBe(0);
  });

  for (const at of [undefined, LECTURE_AT])
    test(`signed out of Echo360 ${at ? 'at a lecture' : 'in the list'}: the way on Moodle stands there`, async ({
      open,
    }) => {
      const page = await open('videosEndedFault', at ? { at } : {});
      await page.getByText('Sign in to Echo360 to watch.').waitFor();
      const way = page
        .locator('.instead')
        .getByRole('link', { name: /^Open on Echo360/ });
      await way.waitFor();
      // The link on Moodle: only it signs in.
      expect(await way.getAttribute('href')).toMatch(
        /^https:\/\/learning\.monash\.edu\/mod\/lti\/view\.php\?id=\d+$/,
      );
      expect(await play(page).count()).toBe(0);
      await button(page, 'Try again').press('Enter');
      expect(await sent(page)).toEqual([
        'opened',
        'readRecordings',
        'readRecordings',
      ]);
    });

  test('while Unidock signs in, a pressed lecture waits and is not loaded', async ({
    open,
  }) => {
    const page = await open('videosSigningInReading');
    await page.getByText('Sign in to Echo360 to watch. Updating…').waitFor();
    expect(await page.locator('iframe').count()).toBe(0);
    expect(await button(page, 'Try again').count()).toBe(0);
  });

  test('what was not read is named, and never said to be none', async ({
    open,
  }) => {
    const page = await open('videosNotReadFault');
    const panel = page.locator('.week-items');
    await panel
      .getByText('The lecture recordings could not be read.')
      .waitFor();
    await panel.getByRole('link', { name: /^Lecture recordings/ }).waitFor();
    expect(await panel.innerText()).not.toMatch(/no video|no lecture|Ask a t/);
  });

  test.for([
    ['videosNone', 'There are no videos in this unit.'],
    ['videosNoneTimed', 'Pages and lessons that were not read: 1.'],
    ['videosEmpty', 'Echo360 lists no lectures for this unit.'],
    ['videosCut', 'Echo360 lists something here that Unidock does not know.'],
    ['videosOldFault', 'They are shown as they were yesterday 21:14.'],
  ] as const)('%s says: %s', async ([name, words], { open }) => {
    const page = await open(name);
    await page.getByText(words).waitFor();
  });

  test('a unit without a tool is not asked about, nor a completed one that was read', async ({
    open,
  }) => {
    for (const name of ['videosNone', 'videosCompleted'] as const) {
      const page = await open(name);
      await page.locator('.week-items').waitFor();
      expect(await sent(page)).toEqual(['opened']);
    }
    // Its own "Sync now" reads them.
    const page = await open('videosCompleted');
    await page.locator('.banner').getByRole('button').first().press('Enter');
    await page.waitForFunction('window.sent.length === 3');
    expect(await sent(page)).toEqual(['opened', 'syncUnit', 'readRecordings']);
  });

  test('offline a video needs a connection, and one that plays is left alone', async ({
    open,
  }) => {
    const page = await open('videos', { at: LECTURE_AT });
    await page.context().setOffline(true);
    const needs = button(page, /^Needs a connection/);
    await needs.waitFor();
    expect(await needs.isDisabled()).toBe(true);
    await page.context().setOffline(false);
    await play(page).press('Enter');
    await inPlayer(page);
    await page.context().setOffline(true);
    await page.getByText('Offline', { exact: true }).waitFor();
    expect(await page.locator('.video iframe').count()).toBe(1);
  });

  test('Echo360 stands beside Moodle and Ed once it was asked', async ({
    open,
  }) => {
    const page = await open('videosEndedFault');
    await button(page, /^Echo360/).click();
    expect(await card(page).innerText()).toContain('Signed out');
    expect(
      await card(page)
        .getByRole('link', { name: /^Open Echo360/ })
        .getAttribute('href'),
    ).toContain('https://learning.monash.edu/mod/lti/view.php?id=');
    const without = await open('unit');
    expect(await button(without, /^Echo360/).count()).toBe(0);
  });
});

describe.concurrent('videos between texts', () => {
  const boxes = (page: Page) => page.locator('.text .video');
  const frames = (page: Page) => page.locator('.viewer iframe');
  const sources = (page: Page) =>
    frames(page).evaluateAll((all) =>
      all.map((one) => (one as HTMLIFrameElement).src),
    );
  const YOUTUBE = `https://www.youtube-nocookie.com/embed/${FILM}?autoplay=1&enablejsapi=1&rel=0&start=90`;
  const ON_PANOPTO = `https://monash.au.panopto.com/Panopto/Pages/Embed.aspx?id=${PANOPTO}&autoplay=true`;

  test('each stands at its place, and no player is there before "Play"', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/71` });
    await boxes(page).nth(1).waitFor();
    await hideCovers(page);
    const more = '(opens in a new tab)';
    expect((await page.locator('.text').innerText()).replace(/\s+/g, ' ')).toBe(
      [
        'First the tide.',
        'Skip this video Play The tide comes in',
        `The tide comes in Open on YouTube ${more}`,
        `Then the pier, and one more if you like ${more} .`,
        'Skip this video Play Panopto video',
        `Panopto video Open on Panopto ${more}`,
        'The last one is on another site.',
        `A look-alike Opens on Ed ${more}`,
      ].join(' '),
    );
    expect(await sources(page)).toEqual([]);
    expect(
      await page
        .getByRole('link', { name: 'Open on YouTube' })
        .getAttribute('href'),
    ).toBe(`https://www.youtube.com/watch?v=${FILM}&t=90s`);
    // One in a sentence stays a link.
    expect(
      await page.getByRole('link', { name: 'one more' }).getAttribute('href'),
    ).toBe(`https://www.youtube.com/watch?v=${FILM}`);
  });

  test('"Play" loads that one alone, by keyboard, and Tab leads past it', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/71` });
    await button(page, 'Play The tide comes in').press('Enter');
    await frames(page).waitFor();
    expect(await sources(page)).toEqual([YOUTUBE]);
    expect(await frames(page).getAttribute('title')).toBe('The tide comes in');
    await button(page, 'Skip this video').first().press('Enter');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toMatch(/^Open on YouTube/);
    await button(page, 'Play Panopto video').press('Enter');
    await frames(page).nth(1).waitFor();
    expect(await sources(page)).toEqual([YOUTUBE, ON_PANOPTO]);
    // Nothing is marked, and nothing is asked of Ed.
    expect(await page.evaluate('window.sent')).toEqual(['opened']);
  });

  test('one that plays goes on when the network goes and comes, and the links follow', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/71` });
    await button(page, 'Play The tide comes in').press('Enter');
    await frames(page).waitFor();
    await frames(page).evaluate((one) => void Object.assign(one, { same: 1 }));
    await page.context().setOffline(true);
    await button(page, 'Needs a connection Panopto video').waitFor();
    expect(await page.locator('.text').getByRole('link').count()).toBe(0);
    await page.context().setOffline(false);
    await page.getByRole('link', { name: 'one more' }).waitFor();
    expect(
      await frames(page).evaluate((one) => 'same' in one && one.isConnected),
    ).toBe(true);
  });

  test('a video that its player refuses says so, with the way to it', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/75` });
    await button(page, /^Play/).press('Enter');
    await page
      .getByText("This video can't be played (it may be private or removed).")
      .waitFor();
    expect(await frames(page).count()).toBe(0);
    await page.getByRole('link', { name: 'Open on YouTube' }).waitFor();
    expect(await findings(page)).toEqual([]);
  });

  test('a slide that is a video shows it, and without an address the way to Ed', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/72` });
    await button(page, 'Play The pier in winter').press('Enter');
    await frames(page).waitFor();
    expect(await sources(page)).toEqual([ON_PANOPTO]);
    await button(page, 'Next').press('Enter');
    await onSlide(page, 'Not there yet');
    expect(await page.locator('.viewer').innerText()).toMatch(
      /Video\s+Opens on Ed/,
    );
    expect(await frames(page).count()).toBe(0);
  });

  test('a page of Moodle has its video too', async ({ open }) => {
    const page = await open('unit', { at: TEXTS_AT.read });
    await button(page, 'Play The wedge in a tank').press('Enter');
    await frames(page).waitFor();
    expect(await sources(page)).toEqual([YOUTUBE.replace('&start=90', '')]);
  });

  for (const width of [900, 320])
    test(`five videos on a page fit into a window of ${width} px`, async ({
      open,
    }) => {
      const page = await open('videosInTexts', {
        at: `${FILMS_AT}/74`,
        width,
        height: 720,
      });
      expect(await boxes(page).count()).toBe(5);
      await button(page, 'Play Short 5').press('Enter');
      await frames(page).waitFor();
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
    });
});

describe.concurrent('the picture of a video before "Play" (P-37)', () => {
  const LIST = { at: 'unit/moodle:1/videos' } as const;
  const SLIDE = { at: `${FILMS_AT}/71` } as const;
  const pictures = (page: Page) => page.locator('.screen img');
  const covers = (page: Page) => page.locator('.screen .cover');
  /** Until so many of them are drawn, not only asked for. */
  const areDrawn = (page: Page, n: number) =>
    page.waitForFunction(
      (n) =>
        [...document.querySelectorAll<HTMLImageElement>('.screen img')].filter(
          ({ complete, naturalWidth }) => complete && naturalWidth === 320,
        ).length === n,
      n,
      { timeout: 5000 },
    );
  const noneLeft = (page: Page) =>
    page.waitForFunction(
      () => !document.querySelector('.screen img'),
      undefined,
      { timeout: 5000 },
    );
  const ECHO = 'https://content.echo360.net.au/0000.0a1b/0c2d-3e/1/poster1.jpg';
  const ON_YOUTUBE = `https://i.ytimg.com/vi/${FILM}/hqdefault.jpg`;
  const ON_PANOPTO = `https://monash.au.panopto.com/Panopto/PublicAPI/SessionPreviewImage?id=${PANOPTO}`;

  for (const [name, at, expected] of [
    ['videos', 'unit/moodle:1/videos', [ECHO, ON_YOUTUBE]],
    ['videos', LECTURE_AT, [ECHO]],
    ['videosInTexts', SLIDE.at, [ON_YOUTUBE, ON_PANOPTO]],
  ] as const)
    test(`${name} at ${at}: each shows its own, without a player, a word or the page's address`, async ({
      open,
    }) => {
      const asked: string[] = [];
      const page = await open(name, { at, asked, picture: () => 'busy' });
      await areDrawn(page, expected.length);
      // With a page's address after it, one would not be equal.
      expect(asked.toSorted()).toEqual([...expected].toSorted());
      expect(await page.locator('iframe').count()).toBe(0);
      for (const picture of await pictures(page).all()) {
        expect(await picture.getAttribute('alt')).toBe('');
        expect(await picture.getAttribute('referrerpolicy')).toBe(
          'no-referrer',
        );
      }
      expect(await findings(page)).toEqual([]);
    });

  for (const now of [DAY, NIGHT])
    for (const picture of ['white', 'black', 'busy'] as const)
      test(`"Play" can be read on a ${picture} picture by ${now === DAY ? 'day' : 'night'}`, async ({
        open,
      }) => {
        const page = await open('videosInTexts', {
          ...SLIDE,
          now,
          picture: () => picture,
        });
        await areDrawn(page, 2);
        expect(await faintOnGlass(page)).toEqual({ checked: true, faint: [] });
      });

  for (const [what, picture] of [
    ['does not come', undefined],
    ['is only the site’s grey one', 'none'],
  ] as const)
    test(`when a picture ${what}, the cover names the unit and the date or site`, async ({
      open,
    }) => {
      const way = { ...LIST, picture: () => picture };
      const page = await open('videos', way);
      await noneLeft(page);
      const words = (await covers(page).allInnerTexts()).map((text) =>
        text.replace(/\s+/g, ' ').trim(),
      );
      const unit = words[0]?.split(' ')[0] ?? '';
      expect(unit).toMatch(/^[A-Z]{3}\d{4}$/);
      expect(words).toEqual([
        `${unit} Mon 12 Oct, 09:00`,
        `${unit} Mon 5 Oct, 09:00`,
        `${unit} Mon 6 Oct 2025, 09:00`,
        `${unit} Echo360`,
        // Nothing to watch yet, so nobody is asked for a picture.
        `${unit} Mon 19 Oct, 09:00`,
        `${unit} YouTube`,
      ]);
      const text = await open('videosInTexts', {
        ...SLIDE,
        picture: () => picture,
      });
      await noneLeft(text);
      expect(
        (await covers(text).allInnerTexts()).map((one) =>
          one.replace(/\s+/g, ' ').trim(),
        ),
      ).toEqual([`${unit} YouTube`, `${unit} Panopto`]);
    });

  test('offline the cover stands there, and the picture comes with the network', async ({
    open,
  }) => {
    let isThere = false;
    const page = await open('videosInTexts', {
      ...SLIDE,
      picture: () => (isThere ? 'busy' : undefined),
    });
    await page.context().setOffline(true);
    await button(page, /^Needs a connection The tide/).waitFor();
    await noneLeft(page);
    isThere = true;
    await page.context().setOffline(false);
    await areDrawn(page, 2);
    // And one that is there stays when the network goes again.
    await page.context().setOffline(true);
    await button(page, /^Needs a connection The tide/).waitFor();
    await areDrawn(page, 2);
  });

  test('signed out of Echo360 the covers stand there, and the pictures come after the sign-in', async ({
    open,
  }) => {
    let isIn = false;
    const page = await open('videosEndedFault', {
      ...LIST,
      picture: () => (isIn ? 'busy' : undefined),
    });
    await covers(page).first().waitFor();
    await noneLeft(page);
    isIn = true;
    await page.evaluate('window.readAgain()');
    await areDrawn(page, 1);
  });

  for (const width of [1440, 1000, 600, 320])
    test(`the words of a cover keep clear of "Play" in a window of ${width} px`, async ({
      open,
    }) => {
      for (const at of [LIST.at, LECTURE_AT]) {
        const page = await open('videos', { at, width, language: 'zh-CN' });
        await covers(page).first().waitFor();
        const gaps = await page.locator('.screen:has(.go)').evaluateAll((all) =>
          all.map((one) => {
            const words = one.querySelector('.cover')?.lastElementChild;
            const go = one.querySelector('.go');
            return (
              (go?.getBoundingClientRect().top ?? 0) -
              (words?.getBoundingClientRect().bottom ?? 0)
            );
          }),
        );
        expect(gaps.length).toBeGreaterThan(0);
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2);
      }
    });
  test('nothing moves when a picture comes', async ({ open }) => {
    const size = async (picture: 'busy' | undefined) => {
      const page = await open('videosInTexts', {
        ...SLIDE,
        picture: () => picture,
      });
      await (picture ? areDrawn(page, 2) : noneLeft(page));
      return page
        .locator('.text .video')
        .evaluateAll((all) =>
          all.map((one) => JSON.stringify(one.getBoundingClientRect())),
        );
    };
    expect(await size('busy')).toEqual(await size(undefined));
  });

  test('a video far down asks for its picture only once it comes near', async ({
    open,
  }) => {
    const asked: string[] = [];
    const page = await open('videosInTexts', {
      at: `${FILMS_AT}/74`,
      // The browser itself asks for what is less than 1,250 px away.
      width: 700,
      height: 700,
      asked,
      picture: () => 'busy',
    });
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLImageElement>('.screen img')
          ?.naturalWidth === 320,
      undefined,
      { timeout: 5000 },
    );
    const last = 'https://i.ytimg.com/vi/made-up-005/hqdefault.jpg';
    await page.waitForTimeout(300);
    expect(asked).toContain('https://i.ytimg.com/vi/made-up-001/hqdefault.jpg');
    expect(asked).not.toContain(last);
    await button(page, 'Play Short 5').scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll<HTMLImageElement>('.screen img')].at(-1)
          ?.naturalWidth === 320,
      undefined,
      { timeout: 5000 },
    );
    expect(asked).toContain(last);
  });

  test('Settings names the three sites that the pictures come from', async ({
    open,
  }) => {
    for (const language of ['en', 'zh-CN'] as const) {
      const page = await open('settings', { language });
      const words = await page.locator('.settings').innerText();
      for (const site of ['YouTube', 'Panopto', 'Echo360'])
        expect(words).toContain(site);
    }
  });
});

describe.concurrent('every video of a unit in one list (A-13)', () => {
  const rows = (page: Page) => page.locator('.videos li');
  const frames = (page: Page) => page.locator('.video iframe');
  const inPlayer = (page: Page) =>
    page.waitForFunction(
      () => document.activeElement?.tagName === 'IFRAME',
      undefined,
      { timeout: 5000 },
    );
  const LIST = { at: 'unit/moodle:1/videos' } as const;

  test('those in texts stand with their place and site, and what was not read is said', async ({
    open,
  }) => {
    const page = await open('videosInTexts', LIST);
    await rows(page).first().waitFor();
    await hideCovers(page);
    expect(
      (await rows(page).allInnerTexts()).map((row) =>
        row.trim().replace(/\s*\n\s*/, ' | '),
      ),
    ).toEqual([
      'What to bring | Week 10: Estuaries, YouTube',
      'The wedge in a tank | How an estuary fills, YouTube',
      // The same one stands again at the end, in a lesson that is gone.
      'The tide comes in | Films of the shore, Watch these in order, YouTube',
      'Panopto video | Films of the shore, Watch these in order, Panopto',
      'The pier in winter | Films of the shore, The pier in winter, Panopto',
      ...[1, 2, 3, 4, 5].map(
        (n) => `Short ${n} | Films of the shore, Five short ones, YouTube`,
      ),
      'YouTube video | Films of the shore, Taken down, YouTube',
      'YouTube video | Films of last year, Slide 1 of 1, YouTube',
    ]);
    expect(await frames(page).count()).toBe(0);
    await page.getByText('Pages and lessons that were not read: 14.').waitFor();
    expect(await page.getByText('There are no videos').count()).toBe(0);
    // It is made from what is saved: only the tool is asked about, as before.
    expect(await page.evaluate('window.sent')).toEqual([
      'opened',
      'readRecordings',
    ]);
  });

  for (const [name, title] of [
    ['The tide comes in', 'Watch these in order'],
    ['The pier in winter', 'The pier in winter'],
    ['The wedge in a tank', 'How an estuary fills'],
  ] as const)
    test(`a press on "${name}" opens its page and plays it there, once`, async ({
      open,
    }) => {
      const page = await open('videosInTexts', LIST);
      await rows(page).getByRole('link', { name }).first().press('Enter');
      await inPlayer(page);
      expect(await page.locator('.viewer > h2').innerText()).toBe(title);
      expect(await frames(page).count()).toBe(1);
      expect(await frames(page).getAttribute('title')).toBe(name);
      const box = await frames(page).boundingBox();
      expect(box?.y).toBeGreaterThanOrEqual(0);
      // The browser's way back leads to its row, and opening the page anew
      // is no press on the video.
      await page.goBack();
      await focusOn(page, name);
      await page.goForward();
      await button(page, `Play ${name}`).waitFor();
      await page.waitForTimeout(300);
      expect(await frames(page).count()).toBe(0);
    });

  test('one in the text of a week opens that week, and plays there', async ({
    open,
  }) => {
    const page = await open('videosInTexts', LIST);
    await rows(page)
      .getByRole('link', { name: 'What to bring' })
      .press('Enter');
    await inPlayer(page);
    expect(await page.locator('.week-items h2').innerText()).toMatch(/Week 10/);
    expect(await frames(page).getAttribute('title')).toBe('What to bring');
  });

  test('the open slide has its videos under it, the playing one marked', async ({
    open,
  }) => {
    const page = await open('videosInTexts', { at: `${FILMS_AT}/74` });
    const slide = button(page, /^Five short ones/);
    const under = page.locator('.slides ul button');
    expect(await under.allInnerTexts()).toEqual(
      [1, 2, 3, 4, 5].map((n) => `Short ${n}`),
    );
    expect(await slide.getAttribute('aria-expanded')).toBe('true');
    await under.nth(3).press('Enter');
    await inPlayer(page);
    expect(await frames(page).getAttribute('title')).toBe('Short 4');
    expect(
      await page.locator('.slides ul [aria-current=true]').innerText(),
    ).toMatch(/^Short 4\s+Playing$/);
    const box = await frames(page).boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(860);
    // Pressed again, it is found again and goes on.
    await frames(page).evaluate((one) => void Object.assign(one, { same: 1 }));
    await under.nth(3).press('Enter');
    await inPlayer(page);
    expect(await frames(page).evaluate((one) => 'same' in one)).toBe(true);
    // The open slide folds them away, and shows them once more.
    await slide.press('Enter');
    expect(await under.count()).toBe(0);
    expect(await slide.getAttribute('aria-expanded')).toBe('false');
    expect(await frames(page).count()).toBe(1);
    await slide.press('Enter');
    expect(await under.count()).toBe(5);
    expect(await findings(page)).toEqual([]);
  });

  test('a slide with one video or none has no list', async ({ open }) => {
    for (const slide of [72, 73, 75]) {
      const page = await open('videosInTexts', { at: `${FILMS_AT}/${slide}` });
      await page.locator('.viewer').waitFor();
      expect(await page.locator('.slides ul').count()).toBe(0);
      expect(await page.locator('.slides [aria-expanded] ~ ul').count()).toBe(
        0,
      );
    }
  });

  test('in a narrow window the bar says how many, and a press folds it', async ({
    open,
  }) => {
    const page = await open('videosInTexts', {
      at: `${FILMS_AT}/74`,
      width: 780,
      height: 800,
    });
    const bar = page.locator('.slides h2 button');
    expect(await bar.innerText()).toMatch(/Slide 4 of 5, 5 videos/);
    await bar.press('Enter');
    await page.locator('.slides ul button').nth(1).press('Enter');
    await inPlayer(page);
    expect(await frames(page).getAttribute('title')).toBe('Short 2');
    expect(await bar.getAttribute('aria-expanded')).toBe('false');
  });

  test('offline a press leads to the video, and nothing starts by itself later', async ({
    open,
  }) => {
    const page = await open('videosInTexts', LIST);
    await page.context().setOffline(true);
    await page.getByText('Offline', { exact: true }).waitFor();
    await rows(page)
      .getByRole('link', { name: 'The tide comes in' })
      .press('Enter');
    await focusOn(page, 'The tide comes in');
    await page.context().setOffline(false);
    await button(page, 'Play The tide comes in').waitFor();
    await page.waitForTimeout(300);
    expect(await frames(page).count()).toBe(0);
  });

  test('with one lesson that is never read, "no videos" is not said', async ({
    open,
  }) => {
    const page = await open('videosNoneTimed', LIST);
    await page.getByText('Pages and lessons that were not read: 1.').waitFor();
    expect(await page.getByText('There are no videos').count()).toBe(0);
  });

  test('a unit that is only on Ed has the list too', async ({ open }) => {
    const page = await open('unitOnlyOnEd', { at: 'unit/ed:903/videos' });
    await page.getByText('Its lessons on Ed have not been read yet.').waitFor();
    expect(await page.getByText('There are no videos').count()).toBe(0);
  });
});

describe.concurrent('search', () => {
  const groups = (page: Page) => page.locator('.results h3').allInnerTexts();
  const line = (page: Page, name: string | RegExp) =>
    page.locator('.results .notices').getByRole('button', { name });
  const preview = (page: Page) => page.locator('.results .reader');
  const sent = (page: Page) =>
    page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  const inBox = (page: Page) =>
    page.evaluate(() => document.activeElement?.matches('[type=search]'));

  test('results open while typing, from any page, and the keyboard stays in the box', async ({
    open,
  }) => {
    const page = await open('search', { at: 'today' });
    await box(page).click();
    await page.keyboard.type('tide');
    await page.locator('.results mark').first().waitFor();
    expect(await inBox(page)).toBe(true);
    expect(await box(page).inputValue()).toBe('tide');
    expect(await page.locator('h1').innerText()).toBe('Search results');
    expect(await groups(page)).toEqual([
      'Materials, 2',
      'Page and lesson text, 3',
      'Announcements, 1',
    ]);
    // What is typed stands in no address, and nothing is asked for.
    expect(new URL(page.url()).hash).toBe('#search');
    expect(page.url()).not.toContain('tide');
    expect(await sent(page)).toEqual(['opened']);
    // Another word follows at once, and an empty box leaves the title.
    await look(page, 'kayak');
    expect(await groups(page)).toEqual(['Page and lesson text, 1']);
    await box(page).fill('');
    await page.locator('.results').waitFor({ state: 'detached' });
    expect(await page.locator('h1').innerText()).toBe('Search results');
    expect(await inBox(page)).toBe(true);
  });

  test('the groups come in their order, and what is in completed units comes last', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'w' });
    const names = (await groups(page)).map((name) => name.split(',')[0]);
    expect(names).toEqual([
      'Units',
      'Deadlines',
      'Materials',
      'Page and lesson text',
      'Announcements',
      'Completed units',
    ]);
    await look(page, 'guest lecture');
    expect(await groups(page)).toEqual(['Completed units, 1']);
    expect(await line(page, /Guest lecture/).innerText()).toContain(
      'Completed',
    );
    expect(await preview(page).innerText()).toContain('Completed');
  });

  test('a group shows five, and more on a press, where the keyboard goes on', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'week' });
    const list = page.getByRole('list', { name: /^Materials/ });
    const lines = list.getByRole('button');
    expect(await lines.count()).toBe(5);
    expect(await lines.nth(0).innerText()).toContain('Week 1');
    expect(await lines.nth(1).innerText()).toContain('Week 2');
    await button(page, 'Show 25 more Materials').press('Enter');
    expect(await lines.count()).toBe(30);
    expect(await focused(page)).toBe(
      (await lines.nth(5).textContent())?.trim(),
    );
    await look(page, 'weekly');
    expect(await lines.count()).toBe(5);
  });

  test('every word must be there, its beginning is enough, and a small mistake is forgiven', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'salt wed' });
    expect(await groups(page)).toEqual(['Materials, 1']);
    await look(page, 'estaury');
    expect(await line(page, /^Week 10: Estuaries|estuary/i).count()).not.toBe(
      0,
    );
  });

  test('the chosen one stands on the right, with its text at the place that was found', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'kayak' });
    const shown = preview(page);
    expect(await shown.getByRole('heading').innerText()).toBe('Old lab plan');
    const mark = shown.locator('.words mark');
    expect(await mark.allInnerTexts()).toEqual(['kayak']);
    const [pane, place] = [await shown.boundingBox(), await mark.boundingBox()];
    if (!pane || !place) throw new Error('Nothing is shown');
    expect(place.y).toBeGreaterThan(pane.y);
    expect(place.y).toBeLessThan(pane.y + pane.height);
    await look(page, 'tide');
    const choice = line(page, /^Where to start/);
    await choice.press('Enter');
    expect(await choice.getAttribute('aria-current')).toBe('true');
    expect(await shown.getByRole('heading').innerText()).toBe('Where to start');
    expect(await shown.locator('.from').innerText()).toMatch(/^Ed, ABC1001/);
    // Choosing opens nothing yet.
    expect(await sent(page)).toEqual(['opened']);
  });

  test('a result opens at its place, and the way back leads to its line', async ({
    open,
  }) => {
    const page = await open('search');
    const ways: [string, RegExp, string, string][] = [
      ['peer', /^Peer tutors|^ABC10/, 'unit/ed:903', 'ABC10**'],
      ['salt', /^How an estuary/, TEXTS_AT.read, 'How an estuary fills'],
      ['teaching', /^Week 10/, 'unit/moodle:1/materials', 'This week the tide'],
      ['what to bring', /^Lab: the/, 'unit/moodle:1/materials', 'What to'],
      ['low tide', /^Where to start/, 'unit/moodle:1/lesson/501/', 'Where'],
      ['sampling', /^Lesson 10/, 'unit/moodle:1/lesson/501', ''],
      ['lecture 10', /^Lecture 10/, LECTURE_AT, 'Lecture'],
      ['field photos', /^Field photos/, 'unit/moodle:1/materials', 'Field'],
      ['map.pdf', /^map\.pdf/, 'unit/moodle:1/text/', 'map.pdf'],
      ['hour early', /^Boats leave/, 'announcements', 'Announcements'],
      ['guest', /^Guest lecture/, 'unit/moodle:3/announcements', 'ABC1003'],
    ];
    for (const [words, name, address, goesOn] of ways) {
      await look(page, words);
      await line(page, name).first().click();
      await preview(page)
        .getByRole('link', { name: 'Open', exact: true })
        .press('Enter');
      await page.waitForFunction(
        (address) => location.hash.startsWith(`#${address}`),
        address,
        { timeout: 5000 },
      );
      if (goesOn) await focusOn(page, goesOn);
      // The words stay in the box, so that the next one is a press away.
      expect(await box(page).inputValue()).toBe(words);
      await page
        .getByRole('link', { name: 'Back to Search results' })
        .press('Enter');
      await page.waitForFunction(
        () => document.activeElement?.matches('.notice[aria-current=true]'),
        undefined,
        { timeout: 5000 },
      );
      expect(await focused(page)).toMatch(name);
    }
  });

  test('an announcement that was found stands open, whatever was chosen there before', async ({
    open,
  }) => {
    const page = await open('search', { at: 'announcements' });
    await button(page, 'All units').click();
    await card(page)
      .getByRole('button', { name: /^ABC1002/ })
      .click();
    await look(page, 'hour early');
    await preview(page)
      .getByRole('link', { name: 'Open', exact: true })
      .click();
    await page
      .locator('.reader')
      .getByRole('heading', { name: 'Boats leave an hour early' })
      .waitFor();
  });

  test('on its way to another page the box is empty again', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'salt' });
    await page.getByRole('link', { name: 'Deadlines', exact: true }).click();
    await focusOn(page, '');
    expect(await box(page).inputValue()).toBe('');
    expect(
      await page.getByRole('link', { name: 'Back to Search results' }).count(),
    ).toBe(0);
  });

  test('a deadline opens on its site only, and each result names its site', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'weekly quiz 10' });
    await line(page, /^Weekly quiz 10/)
      .first()
      .click();
    const shown = preview(page);
    expect(await shown.getByRole('link').count()).toBe(1);
    expect(await shown.getByRole('link').innerText()).toMatch(
      /^Open on Moodle/,
    );
    await look(page, 'lecture 10');
    await line(page, /^Lecture 10/)
      .first()
      .click();
    const link = shown.getByRole('link', { name: 'Open on Echo360' });
    expect(await link.getAttribute('href')).toMatch(
      /^https:\/\/learning\.monash\.edu\/mod\/lti\/view\.php\?id=\d+$/,
    );
  });

  test('one unit can be chosen, and goes when it has no result', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'room' });
    await button(page, 'All units').click();
    await card(page)
      .getByRole('button', { name: /^ABC1002/ })
      .click();
    expect(await groups(page)).toEqual(['Announcements, 1']);
    expect(
      await page.locator('.filters').getByText('ABC1002').first().count(),
    ).toBe(1);
    await look(page, 'salt');
    expect(await groups(page)).toEqual([
      'Materials, 2',
      'Page and lesson text, 1',
    ]);
    expect(await page.locator('.filters').innerText()).toMatch(/^All units/);
  });

  test('Enter leads from the box to the results', async ({ open }) => {
    const page = await open('search', { typed: 'salt' });
    await box(page).press('Enter');
    expect(await focused(page)).toMatch(/^Lecture 8: Salt|^Lab: the salt/);
  });

  test('while a Chinese word is being put together its letters are not looked for', async ({
    open,
  }) => {
    const page = await open('search', { at: 'today', language: 'zh-CN' });
    const session = await page.context().newCDPSession(page);
    await box(page).focus();
    const composing = { text: 'salt', selectionStart: 4, selectionEnd: 4 };
    await session.send('Input.imeSetComposition', composing);
    expect(await box(page).inputValue()).toBe('salt');
    expect(new URL(page.url()).hash).toBe('#today');
    await session.send('Input.insertText', { text: 'salt' });
    await page.locator('.results').waitFor();
  });

  test('what cannot be found is said: nothing, not read yet, not all in the index, another account', async ({
    open,
  }) => {
    const page = await open('search', { typed: 'nothing like it' });
    expect(await page.locator('.empty').innerText()).toBe(
      "No results for 'nothing like it'. Search covers units, deadlines, material titles, page and lesson text, and announcements, not text inside files.",
    );
    const early = await open('searchNotRead', { at: 'search' });
    await box(early).fill('salt');
    await early.locator('.empty', { hasText: 'Not read yet' }).waitFor();
    const half = await open('searchIndexing', { typed: 'week' });
    expect(await half.locator('.banner').allInnerTexts()).toContain(
      'Still indexing 12 items',
    );
    expect(await half.locator('.results').count()).toBe(1);
    const other = await open('searchOtherAccount');
    await box(other).fill('salt');
    await other
      .locator('main')
      .getByText(/with a different account/)
      .waitFor();
    expect(await other.locator('.results').count()).toBe(0);
  });

  test('with the network off everything is found as before', async ({
    open,
  }) => {
    const page = await open('search', { at: 'today' });
    await page.context().setOffline(true);
    await look(page, 'salt');
    await line(page, /^How an estuary/).click();
    await preview(page)
      .getByRole('link', { name: 'Open', exact: true })
      .click();
    await page.locator('.viewer').getByText('Salt below').waitFor();
  });

  for (const width of [1440, 1280, 900, 640, 320])
    test(`the results fit into a window of ${width} px, and a narrow one leads to the chosen one`, async ({
      open,
    }) => {
      const page = await open('search', { width, height: 720, typed: 'week' });
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
      const list = await page.locator('.results .notices').boundingBox();
      const shown = await preview(page).boundingBox();
      if (!list || !shown) throw new Error('Nothing is shown');
      expect(shown.y > list.y).toBe(width < 1000);
      await line(page, /^Week 2/).press('Enter');
      if (width < 1000) expect(await focused(page)).toBe('Week 2');
      else expect(await focused(page)).toContain('Section');
    });
});

describe.concurrent('student support', () => {
  const groups = (page: Page) => page.locator('.support h2').allInnerTexts();
  const ours = SUPPORT.map(({ title }) => title.en);
  const own = (page: Page) =>
    page.getByRole('list', { name: 'On your Moodle' }).getByRole('link');

  test('the menu leads to it, with the own pages on Moodle first and every link in its order', async ({
    open,
  }) => {
    const page = await open('support', { at: 'today' });
    await page.getByRole('link', { name: 'Student support' }).press('Enter');
    await page.locator('h1:focus', { hasText: 'Student support' }).waitFor();
    expect(await page.title()).toBe('Student support · Unidock');
    expect(await groups(page)).toEqual(['On your Moodle', ...ours]);
    expect(
      await own(page).evaluateAll((all) =>
        all.map((a) => [a.firstChild?.textContent, a.getAttribute('href')]),
      ),
    ).toEqual([
      [
        'Library skills, with a name that takes two lines',
        'https://learning.monash.edu/course/view.php?id=32',
      ],
      [
        'Science student hub',
        'https://learning.monash.edu/course/view.php?id=31',
      ],
    ]);
    const links = await page.locator('.support a').evaluateAll((all) =>
      all.map((a) => ({
        href: a.getAttribute('href'),
        target: a.getAttribute('target'),
        rel: a.getAttribute('rel'),
      })),
    );
    expect(links.length).toBe(40);
    expect(links.slice(2).map(({ href }) => href)).toEqual(
      SUPPORT.flatMap(({ links }) => links.map(({ url }) => url)),
    );
    for (const { target, rel } of links)
      expect([target, rel]).toEqual(['_blank', 'noreferrer']);
  });

  test('nothing is asked of these pages, and no press is counted', async ({
    open,
  }) => {
    const page = await open('support');
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    const link = page.getByRole('link', { name: /^WES/ });
    await link.hover();
    await link.focus();
    await page.waitForTimeout(300);
    expect(asked).toEqual([]);
    const opening = page.context().waitForEvent('page');
    await link.press('Enter');
    await (await opening).close();
    expect(asked).toEqual([]);
    expect(
      await page.evaluate(() => (window as unknown as { sent: string[] }).sent),
    ).toEqual(['opened']);
  });

  test('the links wait for nothing: not for the first read, a sign-in or an account', async ({
    open,
  }) => {
    const none = await open('supportNone');
    expect(await groups(none)).toEqual(ours);
    const early = await open('supportReading');
    expect(await groups(early)).toEqual(['On your Moodle', ...ours]);
    expect(await early.locator('.support [aria-busy=true] i').count()).toBe(2);
    expect(await early.locator('.support a').count()).toBe(38);
    const first = await open('supportNotRead');
    expect(await first.locator('.support section').first().innerText()).toMatch(
      /^On your Moodle\s+Not read yet$/,
    );
    expect(await first.locator('.support a').count()).toBe(38);
    const other = await open('supportOtherAccount');
    expect(await groups(other)).toEqual(ours);
    expect(await other.locator('main').innerText()).toContain(
      'with a different account',
    );
  });

  test('in Chinese the links have Chinese names, and Monash’s own names stay', async ({
    open,
  }) => {
    const page = await open('support', { language: 'zh-CN' });
    expect(await groups(page)).toEqual([
      '在你的 Moodle 上',
      ...SUPPORT.map(({ title }) => title['zh-CN']),
    ]);
    for (const name of [/^WES/, /^Monash Connect/, /^图书馆（|^图书馆 /])
      expect(await page.getByRole('link', { name }).count()).toBe(1);
  });

  test('with the network off no link can be pressed, and the page says so', async ({
    open,
  }) => {
    const page = await open('support');
    await page.context().setOffline(true);
    await page.locator('.support button').first().waitFor();
    expect(await page.locator('.support a').count()).toBe(0);
    expect(await page.locator('.support button:disabled').count()).toBe(40);
    expect(await page.locator('.banner').allInnerTexts()).not.toEqual([]);
    expect(await findings(page)).toEqual([]);
  });

  for (const width of [1440, 1100, 900, 640, 320])
    test(`the links fit into a window of ${width} px`, async ({ open }) => {
      const page = await open('support', { width, height: 720 });
      expect(await wide(page)).toBe(false);
      expect(await findings(page)).toEqual([]);
    });
});
