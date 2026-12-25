/**
 * What `getContext` of a canvas is in jsdom, which has none: a 2D context that draws nothing, and no WebGL.
 *
 * @param asked - gets the kind of every context somebody asks for
 */
export function fakeContexts(asked: string[]): (kind: string) => CanvasRenderingContext2D | null {
  // Colours are read back as a browser writes them. Everything else is a method.
  const context = new Proxy(
    {},
    { get: (_, name) => (name === 'fillStyle' ? '#000000' : () => ({ width: 10, data: [] })) },
  ) as unknown as CanvasRenderingContext2D;
  return (kind) => {
    asked.push(kind);
    return kind === '2d' ? context : null;
  };
}
