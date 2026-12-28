// Weaving, as functions: a draft and two sets of yarn become a picture of cloth. The picture is an SVG in a data
// address, so the server draws it as well, and every band of the page can use it as its background. Between the threads
// it is clear: the element under it gives that color (`--cloth-ground`), which follows the light and dark of the page.

/** Eight rows of eight: `true` where the warp lies over the weft. */
export type Draft = readonly boolean[];

export const DRAFT_SIZE = 8;
/** The threads of one yarn that lie side by side. */
const STRIPE = 8;
/** The width of a thread with its gap, in units of the picture. */
const CELL = 4;

const draft = (over: (x: number, y: number) => boolean): Draft =>
  Array.from({ length: DRAFT_SIZE ** 2 }, (_, index) => over(index % DRAFT_SIZE, Math.floor(index / DRAFT_SIZE)));

export const DRAFTS: readonly { name: string; draft: Draft }[] = [
  { name: 'Plain', draft: draft((x, y) => (x + y) % 2 === 0) },
  { name: 'Twill', draft: draft((x, y) => (x + y) % 4 < 2) },
  { name: 'Herringbone', draft: draft((x, y) => ((x < 4 ? x : 7 - x) + y) % 4 < 2) },
  { name: 'Basket', draft: draft((x, y) => ((x >> 1) + (y >> 1)) % 2 === 0) },
  { name: 'Diamond', draft: draft((x, y) => ((Math.abs(2 * x - 7) + Math.abs(2 * y - 7)) / 2) % 4 < 2) },
  { name: 'Satin', draft: draft((x, y) => (x * 3 + y) % 8 === 0) },
];

/** What decides, for a thread of the warp and one of the weft, which of them is seen. */
type Over = (x: number, y: number) => boolean;

/** The stretches of a line of threads that are seen, joined across the edge where the picture repeats. */
function runs(length: number, seen: (at: number) => boolean): [from: number, to: number][] {
  const found: [number, number][] = [];
  let start = -1;
  for (let at = 0; at <= length; at++) {
    const on = at < length && seen(at);
    if (on && start < 0) start = at;
    if (on || start < 0) continue;
    const from = start === 0 && seen(length - 1) ? -CELL : start * CELL + 1.8;
    const to = at === length && seen(0) ? (length + 1) * CELL : at * CELL - 1.8;
    found.push([from, to]);
    start = -1;
  }
  return found;
}

const encode = (svg: string): string =>
  `url("data:image/svg+xml,${svg.replaceAll('"', "'").replaceAll('%', '%25').replaceAll('#', '%23').replaceAll('<', '%3C').replaceAll('>', '%3E')}")`;

function weave(columns: number, rows: number, warpOf: (x: number) => string, weftOf: (y: number) => string, over: Over) {
  const paths = new Map<string, string>();
  const add = (color: string, path: string): void => void paths.set(color, (paths.get(color) ?? '') + path);
  for (let x = 0; x < columns; x++) {
    const middle = String(x * CELL + CELL / 2);
    for (const [from, to] of runs(rows, (y) => over(x, y))) add(warpOf(x), `M${middle} ${String(from)}V${String(to)}`);
  }
  for (let y = 0; y < rows; y++) {
    const middle = String(y * CELL + CELL / 2);
    for (const [from, to] of runs(columns, (x) => !over(x, y))) add(weftOf(y), `M${String(from)} ${middle}H${String(to)}`);
  }
  const width = columns * CELL;
  const height = rows * CELL;
  const threads = [...paths].map(([color, path], index) => ({ color, path, id: `t${String(index)}` }));
  const image = encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">` +
      `<defs>${threads.map(({ path, id }) => `<path id="${id}" d="${path}"/>`).join('')}</defs>` +
      `<g fill="none" stroke-linecap="round" stroke-width="3.3">` +
      threads.map(({ color, id }) => `<use href="#${id}" stroke="${color}"/>`).join('') +
      `</g><g fill="none" stroke="#fff" stroke-opacity=".17" stroke-linecap="round" stroke-width=".9">` +
      threads.map(({ id }) => `<use href="#${id}"/>`).join('') +
      `</g></svg>`,
  );
  return { image, width, height };
}

export interface Cloth {
  /** A CSS `url()`, ready for `background-image`. */
  image: string;
  width: number;
  height: number;
}

/** A repeat of cloth, or nothing while one of the two directions has no yarn. */
export function weaveCloth(pattern: Draft, warp: readonly string[], weft: readonly string[]): Cloth | undefined {
  if (warp.length === 0 || weft.length === 0) return undefined;
  const yarn = (set: readonly string[]) => (at: number) => set[Math.floor(at / STRIPE) % set.length] ?? '#fff';
  return weave(warp.length * STRIPE, weft.length * STRIPE, yarn(warp), yarn(weft), (x, y) =>
    Boolean(pattern[(y % DRAFT_SIZE) * DRAFT_SIZE + (x % DRAFT_SIZE)]),
  );
}

/** Letters of five by seven, a row to a number. */
const LETTERS: Record<string, readonly number[]> = {
  W: [17, 17, 17, 21, 21, 27, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  R: [30, 17, 17, 30, 20, 18, 17],
  E: [31, 16, 16, 30, 16, 16, 31],
  L: [16, 16, 16, 16, 16, 16, 31],
  O: [14, 17, 17, 17, 17, 17, 14],
  M: [17, 27, 21, 21, 17, 17, 17],
};

/** A word woven into the cloth, as in damask: the warp shows inside the letters and the weft around them. */
export function weaveWord(word: string, warp: string, weft: string): Cloth {
  const scale = 4;
  const margin = 5;
  const columns = (word.length * 6 - 1) * scale + 2 * margin;
  const rows = 7 * scale + 2 * margin;
  const inside: Over = (x, y) => {
    const column = Math.floor((x - margin) / scale);
    const row = Math.floor((y - margin) / scale);
    if (x < margin || y < margin || row > 6) return false;
    const letter = LETTERS[word[Math.floor(column / 6)] ?? ''];
    return column % 6 < 5 && (((letter?.[row] ?? 0) >> (4 - (column % 6))) & 1) === 1;
  };
  return weave(
    columns,
    rows,
    () => warp,
    () => weft,
    // Long threads are tied down here and there; not beside a letter, so that its outline stays clean.
    (x, y) => {
      if (inside(x, y)) return (x * 5 + y) % 14 !== 0;
      return (x * 3 + y) % 8 === 0 && !inside(x, y - 1) && !inside(x, y + 1) && !inside(x - 1, y) && !inside(x + 1, y);
    },
  );
}
