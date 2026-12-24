/**
 * A 2D context for the specs of this group, because jsdom has none. It draws nothing.
 *
 * @param texts - receives the texts that would be drawn
 */
export function fakeContext(texts: string[] = []): CanvasRenderingContext2D {
  const known: Record<string, unknown> = {
    fillText: (text: string) => texts.push(text),
    measureText: () => ({
      width: 10,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 10,
      fontBoundingBoxAscent: 9,
      fontBoundingBoxDescent: 3,
    }),
  };
  return new Proxy(known, {
    get: (own, name) => own[String(name)] ?? (() => undefined),
  }) as unknown as CanvasRenderingContext2D;
}
