/**
 * A number made of a diagram, as large as the client ids of Yjs. The same diagram has the same number everywhere.
 * FNV-1a, with a last step that spreads the bits.
 *
 * @param content - plain data
 */
export function seedId(content: unknown): number {
  let hash = 0x811c9dc5;
  for (const character of JSON.stringify(content)) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}
