import { ApplicationRef, Component, ViewEncapsulation, afterEveryRender, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideFlow, type Edge } from '@wireloom/core';
import { Animating, Page, open, stubReducedMotion, type Opened } from './animation-page.test-d';
import { WlAlongPath } from './public-api';

const straight = (data: Edge['data'] = {}): Edge => ({
  id: 'ab',
  source: 'a',
  target: 'b',
  type: 'animated',
  data: { shape: 'straight', duration: 1000, ...data },
});

const withEdges =
  (...edges: Edge[]) =>
  (page: Page): void => {
    page.edges.set(edges);
  };

const markers = (opened: Opened<Page>): SVGCircleElement[] => [
  ...(opened.fixture.nativeElement as HTMLElement).querySelectorAll<SVGCircleElement>('.wl-animated-edge__marker'),
];
const transform = (opened: Opened<Page>): string | null => markers(opened)[0]?.getAttribute('transform') ?? null;
/** The height at a fraction of the way along the edge from a to b, which is vertical. */
const heightAt = (opened: Opened<Page>, fraction: number): number => {
  const d = (opened.fixture.nativeElement as HTMLElement).querySelector('.angular-flow__edge-path')?.getAttribute('d');
  const [, from = 0, , to = 0] = (d?.match(/[\d.]+/g) ?? []).map(Number);
  return from + (to - from) * fraction;
};
/** The height of the marker. */
const height = (opened: Opened<Page>): number => Number(/translate\(\S+ ([^)]+)\)/.exec(transform(opened) ?? '')?.[1]);

async function settle({ fixture }: Opened<Page>): Promise<void> {
  TestBed.inject(ApplicationRef).tick();
  await fixture.whenStable();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AnimatedEdge', () => {
  it('moves its marker along the path with the clock, turned into its direction', async () => {
    const opened = await open(Animating, withEdges(straight()));
    await settle(opened);
    expect(markers(opened)[0]?.getAttribute('r')).toBe('4');
    expect(opened.clock.scheduled).toBe(1);
    opened.clock.advance(256);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.256), 1);
    expect(transform(opened)).toContain('rotate(90)');
    opened.clock.advance(1000);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.256), 1);
  });

  it('asks for one frame for all edges, and causes no render while it moves', async () => {
    let renders = 0;
    const edges = [straight({ radius: 6 }), { id: 'ac', source: 'a', target: 'c', type: 'animated' } satisfies Edge];
    const opened = await open(Animating, withEdges(...edges));
    TestBed.runInInjectionContext(() => afterEveryRender(() => (renders += 1)));
    await settle(opened);
    expect(markers(opened).map((marker) => marker.getAttribute('r'))).toEqual(['6', '4']);
    const frames = vi.spyOn(opened.clock, 'frame');
    const before = renders;
    const seen = new Set<string | null>();
    for (let frame = 0; frame < 10; frame += 1) {
      opened.clock.tick();
      await opened.fixture.whenStable();
      seen.add(transform(opened));
    }
    expect(before).toBeGreaterThan(0);
    expect(renders).toBe(before);
    expect(frames).toHaveBeenCalledTimes(10);
    expect(seen.size).toBe(10);
    expect(opened.clock.scheduled).toBe(1);
  });

  it('asks for no frame while no animated edge is in view, and goes on when one comes back', async () => {
    const opened = await open(Animating, withEdges(straight()));
    await settle(opened);
    void opened.flow.runtime.viewport.setViewport({ x: -5000, y: 0, zoom: 1 });
    await settle(opened);
    expect(opened.clock.scheduled).toBe(0);
    void opened.flow.runtime.viewport.setViewport({ x: 0, y: 0, zoom: 1 });
    await settle(opened);
    expect(opened.clock.scheduled).toBe(1);
  });

  it('asks for no frame without an edge, or with a duration of 0', async () => {
    const opened = await open(Animating, withEdges(straight({ duration: 0 })));
    await settle(opened);
    expect(opened.clock.scheduled).toBe(0);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.5), 1);
    opened.page.edges.set([straight()]);
    await settle(opened);
    expect(opened.clock.scheduled).toBe(1);
    opened.page.edges.set([]);
    await settle(opened);
    expect(opened.clock.scheduled).toBe(0);
  });

  it('follows the path when a node moves', async () => {
    const opened = await open(Animating, withEdges(straight()));
    await settle(opened);
    opened.clock.advance(512);
    opened.flow.runtime.nodes.updateNode('b', { position: { x: 0, y: 400 } });
    await settle(opened);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.512), 1);
  });

  it('stands still in the middle with prefers-reduced-motion, and follows a change of the setting', async () => {
    const motion = stubReducedMotion(true);
    const opened = await open(Animating, withEdges(straight()));
    await settle(opened);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.5), 1);
    expect(opened.clock.scheduled).toBe(0);
    motion.set(false);
    await settle(opened);
    expect(opened.clock.scheduled).toBe(1);
    opened.clock.advance(256);
    expect(height(opened)).not.toBeCloseTo(heightAt(opened, 0.5), 0);
    motion.set(true);
    await settle(opened);
    expect(height(opened)).toBeCloseTo(heightAt(opened, 0.5), 1);
    expect(opened.clock.scheduled).toBe(0);
  });

  it('leaves no frame and no listener behind', async () => {
    const motion = stubReducedMotion();
    const opened = await open(Animating, withEdges(straight()));
    await settle(opened);
    opened.fixture.destroy();
    expect(opened.clock.scheduled).toBe(0);
    // The one of `injectNodeAnimation()` of the page goes with it as well.
    expect(motion.listeners()).toBe(0);
  });
});

describe('[wlAlongPath]', () => {
  it('moves any element of an SVG along a path, a path that is a point too', async () => {
    @Component({
      imports: [Wireloom, WlAlongPath],
      providers: [provideFlow()],
      template: `<wire-loom [(nodes)]="nodes"
        ><svg><path id="marker" [wlAlongPath]="path()" /></svg
      ></wire-loom>`,
      encapsulation: ViewEncapsulation.None,
    })
    class Own extends Page {
      readonly path = signal('M0,0 L100,0 L100,100');
    }
    const opened = await open(Own);
    await settle(opened);
    const marker = (): string | null | undefined =>
      (opened.fixture.nativeElement as HTMLElement).querySelector('#marker')?.getAttribute('transform');
    opened.clock.advance(1600);
    expect(marker()).toBe('translate(100 60) rotate(90)');
    opened.page.path.set('M5,5 L5,5');
    await settle(opened);
    expect(marker()).toBe('translate(5 5) rotate(0)');
  });
});
