/*
 * An image of a browser loads nothing from outside, so what a picture needs is written into the file.
 */

/** Around the number that stands for an address. A control character, which no file of XML may have. */
const mark = '\u0002';

/** Without a pixel, so that no sign of a broken image is drawn. */
const nothing = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/** Loads what a picture needs, each address once. */
export class Resources {
  private readonly contents = new Map<string, Promise<string>>();

  /**
   * Starts to load an address.
   *
   * @param url - an absolute address
   * @param lost - runs when it cannot be loaded
   * @returns what to write in its place until {@link Resources.fill}
   */
  take(url: string, lost: () => void): string {
    if (!this.contents.has(url)) {
      const content = url.startsWith('data:') ? Promise.resolve(url) : load(url);
      this.contents.set(
        url,
        content.catch(() => {
          lost();
          return nothing;
        }),
      );
    }
    return `${mark}${String([...this.contents.keys()].indexOf(url))}${mark}`;
  }

  /**
   * Puts the contents into a file, and takes out the characters XML does not have.
   *
   * @param text - the file, with what {@link Resources.take} has returned in it
   */
  async fill(text: string): Promise<string> {
    const contents = await Promise.all(this.contents.values());
    return (
      text
        // A `data:` address of the page may have any character.
        .replace(new RegExp(`${mark}(\\d+)${mark}`, 'g'), (_, index) =>
          (contents[Number(index)] ?? '').replace(/["&<>]/g, encodeURIComponent),
        )
        // eslint-disable-next-line no-control-regex -- these are what has to go
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu, '')
    );
  }
}

async function load(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(response.statusText);
  const reader = new FileReader();
  const read = new Promise((resolve, reject) => {
    reader.onload = resolve;
    reader.onerror = reject;
  });
  reader.readAsDataURL(await response.blob());
  await read;
  return reader.result as string;
}
