import { AxeBuilder } from '@axe-core/playwright';
import { type Browser, chromium, type Page } from 'playwright-core';
import { build, type PreviewServer, preview } from 'vite';
import { afterAll, test as anyTest, beforeAll, describe, expect } from 'vitest';
import { NOW, SCREENS, type ScreenName } from './made-up';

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
    build: { outDir: '../../output/screens', emptyOutDir: true },
  } as const;
  await build(page);
  server = await preview({
    ...page,
    preview: {
      host: '127.0.0.1',
      port: 0,
      headers: {
        'content-security-policy':
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'",
      },
    },
  });
  address = server.resolvedUrls?.local[0] ?? '';
  // The Edge that is installed, so that no other browser is downloaded.
  browser = await chromium.launch({ channel: 'msedge' });
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

type Way = Readonly<{
  now?: number;
  language?: 'en' | 'zh-CN';
  zone?: string;
  width?: number;
  height?: number;
  calm?: boolean;
}>;

async function openPage(screen: ScreenName, way: Way = {}): Promise<Page> {
  const { language = 'en', zone = 'Australia/Melbourne', calm = true } = way;
  const context = await browser.newContext({
    viewport: { width: way.width ?? 1440, height: way.height ?? 860 },
    timezoneId: zone,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  // No test ever reaches a real site (D-18).
  await context.route('**/*', (route) =>
    route.request().url().startsWith(address)
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  const faults: string[] = [];
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy'))
      faults.push(message.text());
  });
  await page.clock.setFixedTime(way.now ?? DAY);
  const asked = new URLSearchParams({ screen, language, zone });
  await page.goto(`${address}?${asked}`);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  expect(faults).toEqual([]);
  return page;
}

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

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name });
const card = (page: Page) => page.locator('[popover]:popover-open');
const focused = (page: Page) =>
  page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

const NAMES = Object.keys(SCREENS) as ScreenName[];
const LOOKS = [
  { now: DAY, language: 'en' },
  { now: NIGHT, language: 'en' },
  { now: DAY, language: 'zh-CN' },
  { now: NIGHT, language: 'zh-CN' },
] as const;

/** What axe finds, on solid panes: it cannot judge text on glass. */
async function findings(page: Page) {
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
      if (element.closest('.unseen')) continue;
      const { color, fontSize, fontWeight } = getComputedStyle(element);
      const size = Number.parseFloat(fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700);
      const { x, y, width, height } = box;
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

const wide = (page: Page) =>
  page.evaluate(() => {
    const over = (e: Element) => e.scrollWidth > e.clientWidth + 1;
    return [
      document.documentElement,
      ...document.querySelectorAll('main'),
    ].some(over);
  });

describe.concurrent('every state', () => {
  for (const name of NAMES)
    test(`${name}: readable by day and night, in both languages`, async ({
      open,
    }) => {
      for (const look of LOOKS) {
        const page = await open(name, look);
        const night = look.now === NIGHT;
        expect(
          await page
            .locator('html')
            .getAttribute('class')
            .then((c) => c ?? ''),
        ).toBe(night ? 'dark' : '');
        // The folded lists are read as well.
        await page.evaluate(() => {
          for (const fold of document.querySelectorAll('details'))
            fold.open = true;
        });
        expect(await findings(page)).toEqual([]);
        expect(await wide(page)).toBe(false);
        expect(await faintOnGlass(page)).toEqual({ checked: true, faint: [] });
        await page.context().close();
      }
    });

  test('cards: readable by day and night', async ({ open }) => {
    for (const now of [DAY, NIGHT])
      for (const opener of [/Map critique/, /^Moodle/, 'All units']) {
        const page = await open('check', { now });
        await button(page, opener).click();
        expect(await card(page).count()).toBe(1);
        expect(await findings(page)).toEqual([]);
        await page.context().close();
      }
  });

  test('narrow windows, as with a page zoomed to 200%', async ({ open }) => {
    for (const width of [1280, 900, 640, 320]) {
      const page = await open('full', { width, height: 720 });
      expect([width, await wide(page)]).toEqual([width, false]);
      await page.context().close();
    }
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
    await expect
      .poll(() => page.getByRole('status').first().innerText())
      .toBe('Updated 09:38');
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
  ] as const)(
    '%s: the reason stands above the saved deadlines',
    async ([name, words], { open }) => {
      const page = await open(name);
      expect(await page.locator('.banner').innerText()).toContain(words);
      expect(await page.getByText('Weekly quiz 10').count()).toBeGreaterThan(0);
    },
  );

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

describe.concurrent('by keyboard', () => {
  test('every control is reached, once, with a visible ring', async ({
    open,
  }) => {
    const page = await open('full');
    const controls = await page.evaluate(
      () =>
        [...document.querySelectorAll('button, a[href], summary')].filter((e) =>
          e.checkVisibility({ contentVisibilityAuto: true }),
        ).length,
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

  test('the done list opens and links to Moodle', async ({ open }) => {
    const page = await open('usual');
    await page.locator('summary', { hasText: '4 done' }).press('Enter');
    const link = page.getByRole('link', { name: /Weekly quiz 9/ });
    expect(await link.getAttribute('href')).toBe(
      'https://learning.monash.edu/mod/quiz/view.php?id=9',
    );
  });
});

test.concurrent('a card never leaves the window', async ({ open }) => {
  const page = await open('full', { width: 1280, height: 720 });
  for (const row of await page.locator('[data-due]').all()) {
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
});

test.concurrent('the piece that is pressed shrinks, unless motion is reduced', async ({
  open,
}) => {
  for (const calm of [false, true]) {
    const page = await open('usual', { calm });
    const row = button(page, /Lab notebook 3/);
    await row.hover();
    await page.mouse.down();
    await page.waitForTimeout(350);
    const scale = await row.evaluate(
      (e) => getComputedStyle(e.parentElement as Element).scale,
    );
    expect(scale).toBe(calm ? 'none' : '0.97');
    await page.mouse.up();
  }
});
