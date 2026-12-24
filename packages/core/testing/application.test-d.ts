import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WlNodeType, Wireloom, type Edge, type IsValidConnection, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting, type WireloomTestingOptions } from '@wireloom/core/testing';

/*
 * An application with the kit, and its tests: written as an application writes them, with the public testing API
 * and nothing else of the library. They run under jsdom and in a browser as they are. With this name the file is
 * type checked, and is neither run as a spec nor shipped.
 */

@Component({
  imports: [WlNodeType, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [isValidConnection]="isAllowed"
      [fitView]="fit()"
      (connect)="saved.push($event.source + '-' + $event.target)"
    >
      <ng-template wlNodeType="task" let-data="data"
        ><strong>{{ data['title'] }}</strong></ng-template
      >
    </wire-loom>
  `,
})
class Editor {
  readonly fit = signal(false);
  readonly nodes = signal<Node[]>([
    { id: 'start', type: 'input', position: { x: 100, y: 0 }, data: { label: 'Start' } },
    { id: 'work', position: { x: 100, y: 200 }, data: { label: 'Work' } },
    { id: 'end', type: 'output', position: { x: 100, y: 400 }, data: { label: 'End' } },
    { id: 'note', type: 'task', position: { x: 400, y: 0 }, data: { title: 'Read me' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'first', source: 'start', target: 'work' }]);
  readonly saved: string[] = [];
  /** The rule of the application: nothing skips the work. */
  protected readonly isAllowed: IsValidConnection = ({ source }) => source !== 'start';
}

function open(options?: WireloomTestingOptions, prepare?: (editor: Editor) => void) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(options)] });
  const fixture = TestBed.createComponent(Editor);
  prepare?.(fixture.componentInstance);
  return { editor: fixture.componentInstance, flow: FlowHarness.find(fixture) };
}

export function describeApplication(): void {
  describe('an application with the kit', () => {
    it('finds its nodes, edges and handles', () => {
      const { flow } = open();
      expect(flow.nodeIds()).toEqual(['start', 'work', 'end', 'note']);
      expect(flow.node('note').element.textContent.trim()).toBe('Read me');
      expect(flow.node('work').bounds()).toEqual({ x: 100, y: 200, width: 150, height: 40 });
      expect(flow.edge('first').endpoints()).toMatchObject({ sourceX: 175, sourceY: 43, targetX: 175, targetY: 197 });
      expect(flow.node('work').handle('target').edgeIds()).toEqual(['first']);
    });

    it('connects two handles', async () => {
      const { editor, flow } = open();
      await flow.connect({ source: 'work', target: 'end' });
      expect(editor.edges()).toEqual([
        { id: 'first', source: 'start', target: 'work' },
        { id: 'test-edge-1', source: 'work', target: 'end' },
      ]);
      expect(editor.saved).toEqual(['work-end']);
      expect(flow.edge('test-edge-1').element.querySelector('path')?.getAttribute('d')).toMatch(/^M175,243/);
    });

    it('does not connect what its rule forbids', async () => {
      const { editor, flow } = open();
      await flow.connect({ source: 'start', target: 'end' });
      expect(editor.edges()).toHaveLength(1);
      expect(editor.saved).toEqual([]);
    });

    it('drags a node, and its array has the new position', async () => {
      const { editor, flow } = open();
      await flow.node('note').dragTo({ x: 500, y: 50 });
      expect(editor.nodes()[3]?.position).toEqual({ x: 500, y: 50 });
      expect(flow.node('note').isSelected()).toBe(true);
    });

    it('selects an edge', async () => {
      const { editor, flow } = open();
      await flow.edge('first').click();
      expect(editor.edges()[0]?.selected).toBe(true);
    });

    it('deletes a node with its edges, and the last edge alone', async () => {
      const { editor, flow } = open();
      await flow.connect({ source: 'work', target: 'end' });
      await flow.node('start').delete();
      expect(editor.nodes().map(({ id }) => id)).toEqual(['work', 'end', 'note']);
      expect(flow.edgeIds()).toEqual(['test-edge-1']);
      await flow.edge('test-edge-1').delete();
      expect(editor.edges()).toEqual([]);
      expect(flow.nodeIds()).toHaveLength(3);
    });

    it('shows all its nodes, whatever the size of its container', () => {
      const { flow } = open({ containerSize: { width: 400, height: 300 } }, (editor) => {
        editor.fit.set(true);
      });
      const { x, y, zoom } = flow.viewport();
      expect(zoom).toBeLessThan(1);
      for (const bounds of flow.nodes().map((node) => node.bounds())) {
        expect(bounds.x * zoom + x).toBeGreaterThan(0);
        expect((bounds.x + bounds.width) * zoom + x).toBeLessThan(400);
        expect(bounds.y * zoom + y).toBeGreaterThan(0);
        expect((bounds.y + bounds.height) * zoom + y).toBeLessThan(300);
      }
    });
  });
}
