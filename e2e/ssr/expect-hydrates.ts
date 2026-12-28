// The hydration layer. `hydrate` loads a page as the server sends it, watches it while the browser takes it
// over, and tells
//   - everything the page prints as an error or a warning, and every exception,
//   - every element of the server that is not on the page any more, and every one that came in addition,
//   - every node and edge that is in its flow more than once,
//   - every element that was seen in more than one place or colour,
//   - every element that was without a class of the server for a moment, during which the browser may paint.
//
// The elements are taken when the parser is done and before the first module script runs: that is the
// `interactive` ready state. Run it against a DEVELOPMENT build: a production build does not check the DOM
// while hydrating, so a mismatch prints nothing.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type ConsoleMessage, type Page } from '@playwright/test';

/** What happened to a page while it hydrated. Each list is empty for a page without a fault. */
export interface Hydration {
  /** What was printed or thrown. */
  readonly problems: string[];
  /** Elements of the server that are gone. */
  readonly replaced: string[];
  /** Elements the server did not send. */
  readonly added: string[];
  /** Nodes and edges that are in their flow more than once: the one of the server stayed, and there is a new one. */
  readonly twice: string[];
  /** Elements that ended in another place, size or colour than they were first seen in, with both. */
  readonly jumped: string[];
  /** Elements that lost classes and got them back, with the classes. */
  readonly flashed: string[];
}

/** What the script below leaves on the page. */
interface Watched {
  readonly elements: Element[];
  /** What each element that could be seen looked like, one entry for each change. */
  readonly looks: Map<Element, string[]>;
  /** The classes that were missing when a task of the page was done. */
  readonly lost: Map<Element, Set<string>>;
  readonly annotated: boolean;
  frames: number;
  /** The sum of the layout shifts, where the browser tells it. */
  shift: number;
}

declare global {
  interface Window {
    watched?: Watched;
  }
}

/** Runs in the page, before anything of it. */
function watch(): void {
  /** Whether there is something to see of the element itself. A layer that is moved shows nothing. */
  const paints = (element: Element, style: CSSStyleDeclaration): boolean => {
    if (style.visibility !== 'visible' || style.opacity === '0') return false;
    if (element instanceof SVGGeometryElement || element instanceof SVGTextElement) {
      return !element.closest('defs') && (style.fill !== 'none' || style.stroke !== 'none');
    }
    const hasText = [...element.childNodes].some(
      (child) => child.nodeType === Node.TEXT_NODE && child.nodeValue?.trim(),
    );
    return (
      hasText || !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) || parseFloat(style.borderTopWidth) > 0
    );
  };

  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    const elements = [...document.querySelectorAll('body *:not(script)')];
    const watched: Watched = {
      elements,
      looks: new Map(),
      lost: new Map(),
      annotated: document.querySelector('[ngh]') !== null,
      frames: 0,
      shift: 0,
    };
    window.watched = watched;

    const sent = new Map(elements.map((element) => [element, [...element.classList]]));
    new MutationObserver((records) => {
      for (const element of new Set(records.map((record) => record.target as Element))) {
        const missing = (sent.get(element) ?? []).filter(
          (name) =>
            !element.classList.contains(name) &&
            // These only change the pointer.
            !/^(draggable|selectable|connectable)$/.test(name) &&
            // What `dark` and `light` do can also be said without the class.
            getComputedStyle(element).colorScheme !== name,
        );
        if (missing.length > 0) watched.lost.set(element, new Set([...(watched.lost.get(element) ?? []), ...missing]));
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

    if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) watched.shift += (entry as PerformanceEntry & { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    }

    const sample = (): void => {
      watched.frames++;
      for (const element of document.querySelectorAll('.wl-flow, .wl-flow *')) {
        const { left, top, width, height } = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if ((width === 0 && height === 0) || !paints(element, style)) continue;
        const place = [left + scrollX, top + scrollY, width, height].map((value) => value.toFixed(1)).join(' ');
        const look = `${place} ${style.backgroundColor}`;
        const looks = watched.looks.get(element) ?? [];
        if (looks.at(-1) !== look) looks.push(look);
        watched.looks.set(element, looks);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

/** `message.text()` of a logged `Error` is just "Error" in Firefox, so read the arguments. */
async function textOf(message: ConsoleMessage): Promise<string> {
  const parts = await Promise.all(
    message.args().map((arg) => arg.evaluate((value) => (value instanceof Error ? value.message : String(value)))),
  );
  return parts.join(' ') || message.text();
}

/** What Angular itself says in every development build. */
const ANGULAR = /^Angular (hydrated|is running in development mode)/;
/** What Chromium without a graphics card says about itself when it shows a canvas with WebGL. */
const DRIVER = /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, /;
const isProblem = (message: ConsoleMessage): boolean => ['error', 'warning'].includes(message.type());

/** Collects what a page throws, and what it prints from now on: errors and warnings, or what `heeds` says. */
export function listen(page: Page, heeds = isProblem): () => Promise<string[]> {
  const output: Promise<string>[] = [];
  page.on('pageerror', (error) => output.push(Promise.resolve(error.message)));
  page.on('console', (message) => {
    const text = message.text();
    if (heeds(message) && !ANGULAR.test(text) && !DRIVER.test(text)) output.push(textOf(message));
  });
  return () => Promise.all(output);
}

/** Keeps the scripts of a page back until the function it returns is called. */
export async function holdScripts(page: Page): Promise<() => void> {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/*.js', async (route) => {
    await released;
    await route.continue();
  });
  return () => {
    release();
  };
}

/** WebKit draws nothing of a page that still loads before it has some 200 characters of text. */
const TEXT = `<p>${'More of the page. '.repeat(20)}</p>`;

/**
 * Serves the pages of `origin` as a slow network does: the HTML stops behind the application, with everything in it on
 * the screen and a paragraph after it, until `finish` is called.
 */
export async function arriveSlowly(origin: string) {
  let finish = (): void => undefined;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const server = createServer((request, response) => {
    void (async () => {
      const answer = await fetch(new URL(request.url ?? '/', origin));
      const body = Buffer.from(await answer.arrayBuffer());
      response.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? 'text/plain' });
      const end = '</app-root>';
      const at = body.indexOf(end);
      if (at >= 0) {
        response.write(Buffer.concat([body.subarray(0, at + end.length), Buffer.from(TEXT)]));
        await finished;
      }
      response.end(body.subarray(at >= 0 ? at + end.length : 0));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${String(port)}`,
    finish,
    close: () => {
      finish();
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Opens a page and starts to watch it. */
export async function open(page: Page, url: string): Promise<void> {
  await page.addInitScript(watch);
  await page.goto(url);
  expect(
    await page.evaluate(() => window.watched?.annotated),
    `${url} was not server-rendered with hydration annotations, so nothing would be checked`,
  ).toBe(true);
}

/** Waits until the flows have done what they do after their first render: measured, and moved if they must. */
export async function settle(page: Page): Promise<void> {
  const frames = () => page.evaluate(() => window.watched?.frames ?? 0);
  const before = await frames();
  await expect.poll(frames).toBeGreaterThan(before + 10);
}

/** What has happened to the elements of the server up to now. */
export function compare(page: Page): Promise<Omit<Hydration, 'problems'>> {
  return page.evaluate(() => {
    const { watched } = window;
    if (!watched) throw new Error('Nobody watches this page.');
    const { elements, looks, lost } = watched;
    const name = (element: Element): string => {
      const id = element.closest('[data-id]')?.getAttribute('data-id');
      const own = [...element.classList].find((one) => one.includes('__') || one.startsWith('wl-'));
      return [id && `${id}:`, element.localName, own].filter(Boolean).join(' ');
    };
    const known = new Set(elements);
    const twice = [...document.querySelectorAll('.wl-flow')].flatMap((flow) => {
      const all = [...flow.querySelectorAll('.wl-node[data-id], .wl-edge[data-id]')].filter(
        (element) => element.closest('.wl-flow') === flow,
      );
      const names = all.map(name);
      return names.filter((one, at) => names.indexOf(one) !== at);
    });
    return {
      replaced: elements.filter((element) => !element.isConnected).map(name),
      added: [...document.querySelectorAll('body *:not(script)')].filter((element) => !known.has(element)).map(name),
      twice,
      jumped: [...looks]
        .filter(([, seen]) => {
          const [first = [], last = []] = [seen[0], seen.at(-1)].map((look) => look?.split(' '));
          // Firefox and WebKit place some boxes a twentieth of a pixel elsewhere when they lay them out again.
          return first.some((value, at) => value !== last[at] && !(Math.abs(Number(value) - Number(last[at])) < 0.25));
        })
        .map(([element, seen]) => `${name(element)}: ${seen.join(' -> ')}`),
      flashed: [...lost]
        .map(([element, missing]) => [element, [...missing].filter((one) => element.classList.contains(one))] as const)
        .filter(([, classes]) => classes.length > 0)
        .map(([element, classes]) => `${name(element)}: ${classes.sort().join(' ')}`),
    };
  });
}

/** Loads a page and waits until Angular has taken it over and the flows have settled. */
export async function hydrate(page: Page, url: string, heeds = isProblem): Promise<Hydration> {
  const problems = listen(page, heeds);
  await open(page, url);
  // Angular removes each `ngh` annotation when it claims the element; a failure ends the wait too.
  const left = () =>
    page.locator('[ngh]').evaluateAll((all) => all.map((element) => (element.cloneNode() as Element).outerHTML));
  await expect
    .poll(async () => ((await problems()).length > 0 ? [] : left()), {
      message: 'elements of the server that Angular has not taken over',
      timeout: 15_000,
    })
    .toEqual([]);
  await settle(page);
  return { problems: await problems(), ...(await compare(page)) };
}

const isHydrationProblem = (message: ConsoleMessage): boolean =>
  message.type() === 'error' || (message.type() === 'warning' && /NG0?5\d\d|hydrat/i.test(message.text()));

/** For the pages of another suite: fails on an error, on a warning about hydration and on a replaced element. */
export async function expectHydrates(page: Page, url: string): Promise<void> {
  const { problems, replaced, twice } = await hydrate(page, url, isHydrationProblem);
  expect({ problems, replaced, twice }).toEqual({ problems: [], replaced: [], twice: [] });
}
