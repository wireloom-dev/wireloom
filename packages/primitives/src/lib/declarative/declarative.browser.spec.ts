// A declared flow in a browser, with nothing but primitives.css: what the server sends is taken over, the
// elements are measured, and the mouse writes to the signals of the application.
import { APP_ID, Component, ViewEncapsulation, signal, type ApplicationRef } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { cdp } from 'vitest/browser';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNode } from '../node';
import { WlPane } from '../pane';
import { WlResizeControl } from '../resize';
import { WlViewport } from '../viewport';

@Component({
  selector: 'app-root',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlResizeControl, WlViewport],
  template: `
    <div class="page">
      <div wlFlow>
        <div wlPane></div>
        <div wlViewport>
          <svg wlEdgeLayer>
            @for (link of links(); track link.id) {
              <svg:g wlEdge type="straight" [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
                <svg:path [attr.d]="edge.path()" />
              </svg:g>
            }
          </svg>
          @for (task of tasks; track task.id) {
            <section
              wlNode
              [id]="task.id"
              [(position)]="task.position"
              [(selected)]="task.selected"
              [(width)]="task.width"
              [(height)]="task.height"
            >
              {{ task.id }}
              <i wlHandle type="target" position="left"></i>
              <i wlHandle type="source" position="right" [class.low]="task.id === 'low'"></i>
              <b wlResizeControl position="bottom-right"></b>
            </section>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .page {
      width: 400px;
      height: 300px;
    }
    i,
    b {
      position: absolute;
      top: 50%;
      left: 0;
      width: 10px;
      height: 10px;
      transform: translate(-50%, -50%);
    }
    [position='right'] {
      left: 100%;
    }
    .low {
      top: 100%;
    }
    b {
      top: 100%;
      left: 100%;
      transform: translate(-100%, -100%);
    }
  `,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly tasks = [
    { id: 'a', x: 20, y: 20 },
    { id: 'low', x: 150, y: 150 },
    { id: 'c', x: 280, y: 20 },
  ].map(({ id, x, y }) => ({
    id,
    position: signal({ x, y }),
    selected: signal(false),
    width: signal(100),
    height: signal(40),
  }));
  readonly links = signal([
    { id: 'a-low', from: 'a', to: 'low' },
    { id: 'low-c', from: 'low', to: 'c' },
  ]);
}

const providers = [provideClientHydration(), { provide: APP_ID, useValue: 'declared' }];
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const line = (...numbers: readonly number[]) =>
  ['M ', ',', 'L ', ','].map((sign, at) => `${sign}${String(numbers[at])}`).join('');
const paths = () => all('path').map((path) => path.getAttribute('d'));

/** Puts the page of the server into the document. */
async function serve(): Promise<void> {
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
}

let app: ApplicationRef | undefined;
afterEach(() => {
  app?.destroy();
  app = undefined;
});

it('is on the page before the application runs, and hydration keeps every element', async () => {
  await serve();
  const server = all('app-root *');
  const styles = () => all('section').map((node) => node.style.cssText);
  const [sent, lines] = [styles(), paths()];
  expect(sent[1]).toContain('translate(150px, 150px)');
  expect(sent.join()).not.toContain('hidden');
  // Every handle in the middle of its side.
  expect(lines).toEqual(['M 120,40L 150,170', 'M 250,170L 280,40']);

  const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
  app = await bootstrapApplication(Page, { providers });
  await app.whenStable();
  // The first measurement finds the outer sides of the handles, and the one a stylesheet has moved.
  await expect.poll(paths).toEqual(['M 125,40L 145,170', 'M 255,190L 275,40']);
  for (const spy of reported) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
  expect(all('app-root *').filter((element, index) => element !== server[index])).toEqual([]);
  expect(all('app-root *')).toHaveLength(server.length);
  expect(styles()).toEqual(sent);
});

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}
/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function mouse(type: string, x: number, y: number): Promise<unknown> {
  const frame = window.frameElement as HTMLElement | null;
  const rect = frame?.getBoundingClientRect();
  const scale = frame && rect ? rect.width / frame.offsetWidth : 1;
  const at = { x: (rect?.left ?? 0) + x * scale, y: (rect?.top ?? 0) + y * scale };
  const held = type === 'mouseMoved' ? { buttons: 1 } : { buttons: 1, clickCount: 1 };
  return (cdp() as unknown as Protocol).send('Input.dispatchMouseEvent', { type, ...at, button: 'left', ...held });
}

async function drag(from: Element | undefined, by: { x: number; y: number }): Promise<void> {
  const { left, top, width, height } = from?.getBoundingClientRect() ?? new DOMRect();
  const [x, y] = [left + width / 2, top + height / 2];
  await mouse('mousePressed', x, y);
  await mouse('mouseMoved', x + 5, y + 5);
  await mouse('mouseMoved', x + by.x, y + by.y);
  await mouse('mouseReleased', x + by.x, y + by.y);
}

it('moves and resizes with the mouse, and the application has it in its signals', async () => {
  await serve();
  app = await bootstrapApplication(Page, { providers });
  await expect.poll(paths).toEqual(['M 125,40L 145,170', 'M 255,190L 275,40']);
  const [task] = (app.components[0]?.instance as Page | undefined)?.tasks ?? [];
  if (!task) throw new Error('The page has no task.');

  const { x } = task.position();
  await drag(all('section')[0], { x: 30, y: 60 });
  expect(task.selected()).toBe(true);
  const moved = task.position();
  expect(moved.x).toBeGreaterThan(x);
  await expect
    .poll(() => all('section')[0]?.style.transform)
    .toBe(`translate(${String(moved.x)}px, ${String(moved.y)}px)`);
  await expect.poll(() => paths()[0]).toBe(line(moved.x + 105, moved.y + 20, 145, 170));

  await drag(all('b')[0], { x: 20, y: 20 });
  const [width, height] = [task.width(), task.height()];
  expect([width > 100, height > 40]).toEqual([true, true]);
  await expect.poll(() => all('section')[0]?.offsetWidth).toBe(width);
  // The end of the edge follows the side that moved.
  await expect.poll(() => paths()[0]).toBe(line(moved.x + width + 5, moved.y + height / 2, 145, 170));
});
