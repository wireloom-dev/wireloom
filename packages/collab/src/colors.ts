/** Each can be told from a white and from a dark canvas, with a contrast of at least 3 to 1 to both. */
const palette = ['#c2410c', '#0f7b6c', '#2563eb', '#b8336a', '#7c5cd6', '#5a7d0f', '#0e7490', '#a16207'] as const;

/**
 * The colour of somebody. What another client says is not trusted: only a plain colour goes into a style.
 *
 * @param color - what the client says
 * @param clientId - decides without one
 */
export function colorOf(color: unknown, clientId: number): string {
  if (typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)) return color;
  return palette[Math.abs(clientId) % palette.length] ?? palette[0];
}

/**
 * Black or white, whichever can be read on a colour. One of them always has a contrast of more than 4.5 to 1.
 *
 * @param color - `#rrggbb`
 */
export function textOn(color: string): '#000' | '#fff' {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  // Where the contrast to black and the one to white are the same.
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.179 ? '#000' : '#fff';
}
