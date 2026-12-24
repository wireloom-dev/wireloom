import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Names } from './names';

/**
 * A file of the `files` directory of a schematic, with `__name__`, `__className__` and the selectors
 * filled in. The templates are files of their own, because what they hold is application code: the
 * rules for the components of the library do not apply to it.
 */
export function render(file: string, names: Names): string {
  const source = readFileSync(join(__dirname, file), 'utf8').replaceAll('\r\n', '\n');
  return source.replace(/__(name|className|elementSelector|attributeSelector)__/g, (_, key: keyof Names) => names[key]);
}
