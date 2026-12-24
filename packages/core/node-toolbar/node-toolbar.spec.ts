import { Component, input, signal } from '@angular/core';
import { getNodeToolbarTransform, type Node } from '@wireloom/kernel';
import { NodesState, ViewportState, WlFlow, WlNode, WlPortalOutlet, injectNodeContext } from '@wireloom/primitives';
import { render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { NodeToolbar } from './public-api';

/** A custom node with a toolbar, whose content reads the node around it. */
@Component({ selector: 'app-title', template: '{{ node.data()["label"] }}' })
class Title {
  protected readonly node = injectNodeContext();
}

@Component({
  selector: 'app-task',
  imports: [NodeToolbar, Title],
  template: `<wl-node-toolbar [isVisible]="show()"><app-title /></wl-node-toolbar>`,
})
class Task {
  readonly data = input.required<Record<string, unknown>>();
  protected readonly show = () => this.data()['show'] as boolean | undefined;
}

const task = (id: string, x: number, y: number, fields: Partial<Node> = {}): Node =>
  testNode(id, x, y, { type: 'task', ...fields });

@Component({
  selector: 'app-root',
  imports: [NodeToolbar, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [nodeTypes]="{ task: Task }">
      @if (outside()) {
        <wl-node-toolbar
          [nodeId]="ids()"
          [isVisible]="visible()"
          [position]="position()"
          [align]="align()"
          [offset]="offset()"
          ><b>outside</b></wl-node-toolbar
        >
      }
    </wire-loom>
  `,
})
class Page {
  protected readonly Task = Task;
  readonly nodes = signal<Node[]>([task('a', 0, 0), task('b', 300, 200, { zIndex: 5 })]);
  readonly outside = signal(false);
  readonly ids = signal<string | string[] | undefined>(undefined);
  readonly visible = signal<boolean | undefined>(undefined);
  readonly position = signal<'top' | 'right'>('top');
  readonly align = signal<'start' | 'center'>('center');
  readonly offset = signal(10);
}

async function page() {
  const rendered = await render(Page);
  const { component, fixture, host } = rendered;
  const toolbars = () => [...host.querySelectorAll<HTMLElement>('.angular-flow__node-toolbar')];
  const shown = () => toolbars().map((toolbar) => toolbar.getAttribute('data-id'));
  const set = async (change: () => void) => {
    change();
    await fixture.whenStable();
  };
  const update = (change: (node: Node) => Partial<Node>) =>
    set(() => {
      component.nodes.update((nodes) => nodes.map((node) => ({ ...node, ...change(node) })));
    });
  const select = (...ids: string[]) => update((node) => ({ selected: ids.includes(node.id) }));
  return { ...rendered, toolbars, shown, set, update, select };
}

describe('<wl-node-toolbar> in a custom node', () => {
  it('is there while its node is selected and no other one is', async () => {
    const { shown, select } = await page();
    expect(shown()).toEqual([]);
    await select('a');
    expect(shown()).toEqual(['a']);
    await select('a', 'b');
    expect(shown()).toEqual([]);
    await select('b');
    expect(shown()).toEqual(['b']);
  });

  it('is there or not as isVisible says', async () => {
    const { shown, select, update } = await page();
    await update((node) => ({ data: { ...node.data, show: true } }));
    expect(shown().sort()).toEqual(['a', 'b']);
    await select('a');
    await update((node) => ({ data: { ...node.data, show: false } }));
    expect(shown()).toEqual([]);
  });

  it('is in the root layer, with the context of its node, and goes with the node', async () => {
    const { component, element, set, select, shown, toolbars } = await page();
    await select('a');
    const [toolbar] = toolbars();
    expect(toolbar?.parentElement).toBe(element('[wlPortalOutlet="root"], .angular-flow__renderer > div:last-child'));
    expect(toolbar?.textContent.trim()).toBe('a');
    await set(() => {
      component.nodes.update((nodes) => nodes.filter(({ id }) => id !== 'a'));
    });
    expect(shown()).toEqual([]);
  });
});

describe('<wl-node-toolbar> with a node id', () => {
  it('is beside the node, one above its z-index, and follows the node and the viewport', async () => {
    const { component, fixture, set, update, toolbars } = await page();
    await set(() => {
      component.ids.set('a');
      component.visible.set(true);
      component.outside.set(true);
    });
    const viewport = fixture.debugElement.children[0]?.injector.get(ViewportState);
    const style = () => toolbars()[0]?.style;
    // jsdom writes a transform its own way.
    const written = (transform: string) => {
      const { style } = document.createElement('div');
      style.transform = transform;
      return style.transform;
    };
    const at = (x: number, y: number, zoom: number, position: 'top' | 'right', offset: number) =>
      written(
        getNodeToolbarTransform(
          { x, y, width: 100, height: 40 },
          { x: 0, y: 0, zoom },
          position,
          offset,
          component.align(),
        ),
      );
    expect(style()?.position).toBe('absolute');
    expect(style()?.transform).toBe(at(0, 0, 1, 'top', 10));
    expect(style()?.zIndex).toBe('1');
    await set(() => {
      void viewport?.setViewport({ x: 0, y: 0, zoom: 2 });
    });
    expect(style()?.transform).toBe(at(0, 0, 2, 'top', 10));
    await set(() => {
      component.position.set('right');
      component.align.set('start');
      component.offset.set(3);
    });
    await update((node) => ({ position: { x: node.position.x + 7, y: node.position.y } }));
    expect(style()?.transform).toBe(at(7, 0, 2, 'right', 3));
    await update((node) => ({ selected: node.id === 'a' }));
    expect(style()?.zIndex).toBe('1001');
  });

  it('is beside the bounds of several, above the highest one', async () => {
    const { component, set, toolbars, shown } = await page();
    await set(() => {
      component.ids.set(['a', 'missing', 'b']);
      component.outside.set(true);
    });
    // Without `isVisible` several nodes never have one, selected or not.
    expect(shown()).toEqual([]);
    await set(() => {
      component.visible.set(true);
    });
    expect(shown()).toEqual(['a b']);
    expect(toolbars()[0]?.style.zIndex).toBe('6');
    expect(toolbars()[0]?.style.transform).toBe(
      getNodeToolbarTransform({ x: 0, y: 0, width: 400, height: 240 }, { x: 0, y: 0, zoom: 1 }, 'top', 10, 'center'),
    );
  });

  it('follows the selection rule for one selected node', async () => {
    const { component, set, select, shown } = await page();
    await set(() => {
      component.ids.set(['a']);
      component.outside.set(true);
    });
    expect(shown()).toEqual([]);
    await select('a');
    // The one of the custom node and the one outside.
    expect(shown()).toEqual(['a', 'a']);
  });

  it('is not there for no node, or one that does not exist', async () => {
    const { component, set, shown } = await page();
    await set(() => {
      component.visible.set(true);
      component.outside.set(true);
    });
    expect(shown()).toEqual([]);
    for (const ids of ['missing', [], '']) {
      await set(() => {
        component.ids.set(ids);
      });
      expect(shown()).toEqual([]);
    }
  });
});

@Component({
  selector: 'app-root',
  imports: [NodeToolbar, Wireloom],
  template: `<wire-loom [nodes]="nodes" [nodeTypes]="{ task: Task }">
    <wl-node-toolbar nodeId="b" [isVisible]="true"><b>outside</b></wl-node-toolbar>
  </wire-loom>`,
})
class ServerPage {
  protected readonly Task = Task;
  readonly nodes: Node[] = [task('a', 0, 0, { data: { label: 'inside', show: true } }), task('b', 300, 200)];
}

/** Nodes that say no size, in a flow that cannot measure: a DOM without layout, or a server. */
@Component({
  selector: 'app-root',
  imports: [NodeToolbar, WlFlow, WlNode, WlPortalOutlet],
  template: `<div wlFlow>
    <div wlNode id="sized" [position]="at" [width]="100" [height]="40"></div>
    <div wlNode id="gone" [position]="at" [hidden]="true"></div>
    <div wlNode id="unknown" [position]="at">
      <wl-node-toolbar [isVisible]="true"><b>around</b></wl-node-toolbar>
    </div>
    <wl-node-toolbar [nodeId]="['sized', 'unknown']" [isVisible]="true"><b>one of two</b></wl-node-toolbar>
    <wl-node-toolbar [nodeId]="['sized', 'gone']" [isVisible]="true"><b>one is hidden</b></wl-node-toolbar>
    <div wlPortalOutlet="root"></div>
  </div>`,
})
class Unmeasured {
  protected readonly at = { x: 10, y: 20 };
}

describe('<wl-node-toolbar> of a node without a size', () => {
  it('is not there until the node is measured, in the browser and on the server', async () => {
    const texts = (root: ParentNode) =>
      [...root.querySelectorAll('.angular-flow__node-toolbar')].map((toolbar) => toolbar.textContent.trim());
    const { host, fixture } = await render(Unmeasured);
    expect(texts(host)).toEqual(['one is hidden']);
    expect(texts(new DOMParser().parseFromString(await renderOnServer(Unmeasured), 'text/html'))).toEqual([
      'one is hidden',
    ]);
    fixture.debugElement.children[0]?.injector
      .get(NodesState)
      .setMeasurements([{ id: 'unknown', dimensions: { width: 50, height: 30 } }]);
    await fixture.whenStable();
    expect(texts(host).sort()).toEqual(['around', 'one is hidden', 'one of two']);
  });
});

describe('<wl-node-toolbar> on the server', () => {
  it('is in the HTML, in the root layer, with nothing of a browser touched', async () => {
    const html = await renderOnServer(ServerPage);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const toolbars = [...parsed.querySelectorAll('.angular-flow__renderer > div > .angular-flow__node-toolbar')];
    expect(toolbars.map((toolbar) => [toolbar.getAttribute('data-id'), toolbar.textContent.trim()]).sort()).toEqual([
      ['a', 'inside'],
      ['b', 'outside'],
    ]);
  });
});
