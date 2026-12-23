/** The recorded results of the upstream functions (decision D11), one JSON file per comparison. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface GoldenCase {
  /** Encoded input, see `encode`. */
  input: unknown;
  /** Encoded outcome of the upstream function. */
  output: unknown;
}

export interface Golden {
  name: string;
  /** The spec that recorded the file: two specs must not share a name. */
  spec: string;
  seed: number;
  cases: GoldenCase[];
}

export const GOLDEN_DIR = fileURLToPath(new URL('../golden/', import.meta.url));

export const goldenFile = (directory: string, name: string): string =>
  join(directory, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);

export function readGolden(file: string): Golden | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Golden) : null;
}

/** Writes the file formatted as the repository formats JSON; the same input gives the same bytes. */
export async function writeGolden(directory: string, golden: Golden): Promise<void> {
  const file = goldenFile(directory, golden.name);
  const previous = readGolden(file);
  if (previous && previous.spec !== golden.spec) {
    throw new Error(`differential "${golden.name}" is declared in ${previous.spec} and in ${golden.spec}`);
  }
  const { format } = await import('prettier');
  mkdirSync(directory, { recursive: true });
  writeFileSync(file, await format(JSON.stringify(golden, null, 2), { parser: 'json', printWidth: 120 }));
}
