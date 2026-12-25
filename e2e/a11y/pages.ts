import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fixture } from './playwright.config';

/** A page the suite opens. */
export interface TestPage {
  /** What the messages of a failure call it. */
  readonly name: string;
  readonly url: string;
  /** How many flows it has. */
  readonly flows: number;
  /** The button that has to be pressed before there is anything to see. */
  readonly load?: string;
}

const directory = fileURLToPath(new URL('../../apps/examples/src/app/generic-tests', import.meta.url));

/** Read from the sources, so that a new test page is scanned without anybody saying so. */
const generic: TestPage[] = readdirSync(directory, { withFileTypes: true })
  .filter((area) => area.isDirectory())
  .flatMap((area) =>
    readdirSync(`${directory}/${area.name}`, { withFileTypes: true, recursive: true })
      // `<name>/<name>.ts` is a page; what is beside it belongs to it.
      .filter((file) => file.isFile() && file.parentPath.endsWith(file.name.replace(/\.ts$/, '')))
      .map((file) => file.parentPath.slice(`${directory}/${area.name}`.length).replaceAll('\\', '/').slice(1))
      .map((name) => ({
        name: `${area.name}/${name}`,
        url: `/tests/generic/${area.name}/${name}`,
        flows: 1,
      })),
  );

/** The pages of fixture/. */
export const own = {
  walkthrough: { name: 'walkthrough', url: `${fixture}/walkthrough`, flows: 1 },
  components: { name: 'components', url: `${fixture}/components`, flows: 1 },
  editor: { name: 'editor', url: `${fixture}/editor`, flows: 1 },
  translated: { name: 'translated', url: `${fixture}/translated`, flows: 1 },
} satisfies Record<string, TestPage>;

export const PAGES: readonly TestPage[] = [
  ...generic,
  { name: 'backgrounds', url: '/examples/backgrounds', flows: 4 },
  { name: 'color-mode', url: '/examples/color-mode', flows: 1 },
  { name: 'measurement-race', url: '/examples/measurement-race', flows: 1, load: 'Load nodes' },
  ...Object.values(own),
];
