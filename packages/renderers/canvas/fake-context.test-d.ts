/* A 2D context that writes down what is drawn. jsdom has none. With this name the file is checked and not shipped. */

/** One `stroke()`, `fill()` or `fillText()`, with the path and the state it had. */
export interface Drawn {
  readonly how: 'stroke' | 'fill' | 'text';
  readonly path: readonly string[];
  readonly color: string;
  readonly width: number;
  readonly alpha: number;
  readonly dash: readonly number[];
  readonly dashOffset: number;
}

/** What the canvas of the tests draws with. */
export class FakeContext {
  readonly drawn: Drawn[] = [];
  strokeStyle = '';
  fillStyle = '';
  lineWidth = 1;
  lineDashOffset = 0;
  globalAlpha = 1;
  font = '';
  transform: readonly number[] = [];
  cleared = 0;
  private path: string[] = [];
  private dash: readonly number[] = [];

  /** Forgets what was drawn. */
  take(): Drawn[] {
    return this.drawn.splice(0);
  }
  setTransform(...values: number[]): void {
    this.transform = values;
  }
  clearRect(): void {
    this.cleared++;
  }
  beginPath(): void {
    this.path = [];
  }
  moveTo(...at: number[]): void {
    this.add('M', at);
  }
  lineTo(...at: number[]): void {
    this.add('L', at);
  }
  bezierCurveTo(...at: number[]): void {
    this.add('C', at);
  }
  rect(...at: number[]): void {
    this.add('R', at);
  }
  roundRect(...at: number[]): void {
    this.add('O', at);
  }
  setLineDash(dash: readonly number[]): void {
    this.dash = dash;
  }
  measureText(text: string) {
    const width = text.length * 10;
    return {
      width,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: width,
      fontBoundingBoxAscent: 9,
      fontBoundingBoxDescent: 3,
    };
  }
  stroke(): void {
    this.write('stroke', this.strokeStyle);
  }
  fill(): void {
    this.write('fill', this.fillStyle);
  }
  fillText(text: string, x: number, y: number): void {
    this.path = [];
    this.add(text, [x, y]);
    this.write('text', this.fillStyle);
  }
  private add(command: string, at: readonly number[]): void {
    this.path.push(command + at.map((value) => String(Math.round(value * 100) / 100)).join());
  }
  private write(how: Drawn['how'], color: string): void {
    this.drawn.push({
      how,
      color,
      path: [...this.path],
      width: this.lineWidth,
      alpha: this.globalAlpha,
      dash: this.dash,
      dashOffset: this.lineDashOffset,
    });
  }
}

/** Gives every canvas of the page such a context, and returns the last one. */
export function fakeCanvas(): { readonly context: FakeContext } {
  const contexts = new Map<HTMLCanvasElement, FakeContext>();
  let last = new FakeContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    last = contexts.get(this) ?? new FakeContext();
    contexts.set(this, last);
    return last as unknown as RenderingContext;
  });
  return {
    get context() {
      return last;
    },
  };
}
