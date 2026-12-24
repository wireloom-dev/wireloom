import {
  ApplicationRef,
  Component,
  ComponentRef,
  Directive,
  createComponent,
  effect,
  input,
  inputBinding,
  outputBinding,
  signal,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { createApplication } from '@angular/platform-browser';
import {
  Handle,
  Wireloom,
  injectFlow,
  injectFlowEvent,
  injectFlowRuntime,
  provideWireloom,
  type FlowDocument,
  type FlowGesture,
  type Node,
} from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { Page, bound, open } from './flow.test-d';

@Component({ imports: [Wireloom], template: `<wire-loom ${bound} />` })
class Plain extends Page {}

describe('WP-407, export and persistence', () => {
  const saved: string[] = [];
  @Directive({ selector: '[appAutosave]' })
  class Autosave {
    constructor() {
      const flow = injectFlow();
      const { clock } = injectFlowRuntime();
      let wait: (() => void) | undefined;
      injectFlowEvent('transaction', () => {
        wait?.();
        wait = clock.timeout(() => saved.push(JSON.stringify(flow.toObject())), 500);
      });
    }
  }
  @Component({ imports: [Autosave, Wireloom], template: `<wire-loom appAutosave ${bound} />` })
  class Saving extends Page {}

  it('saves once after the last step, and puts a document back in one step', async () => {
    const { flow, page, steps } = await open(Saving);
    saved.length = 0;
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(300);
    await flow.node('b').drag({ x: 10, y: 0 });
    await flow.advance(300);
    expect(saved).toEqual([]);
    await flow.advance(300);
    expect(saved).toHaveLength(1);
    const document = JSON.parse(saved[0] ?? '') as FlowDocument;
    page.nodes.set([]);
    page.edges.set([]);
    await flow.settle();
    steps.length = 0;
    const { nodes, edges, transactions } = flow.runtime;
    transactions.transact(() => {
      nodes.setNodes(document.nodes);
      edges.setEdges(document.edges);
    });
    expect(steps).toHaveLength(1);
    await flow.settle();
    expect(page.nodes().map(({ position }) => position.x)).toEqual([10, 300, 610]);
    expect(flow.edge('ab').exists()).toBe(true);
  });
});

describe('WP-409, developer tools', () => {
  it('see the gesture that runs, the commands with their keys, each transaction and what is logged', async () => {
    const { flow, steps } = await open(Plain);
    const { commands, diagnostics, input, interaction, keymap } = flow.runtime;
    const seen = new Set<string>();
    const watch: FlowGesture = {
      name: 'watch',
      priority: Number.MAX_SAFE_INTEGER,
      alongside: '*',
      recognize: (_, { running }) => {
        for (const { name } of running) seen.add(name);
        return null;
      },
    };
    input.addGesture(watch);
    const log = vi.spyOn(diagnostics, 'log');
    flow.driver.down({ x: 20, y: 20 }, { on: flow.node('a').element });
    flow.driver.move({ x: 60, y: 20 });
    expect(interaction.active()).toEqual(['node-drag']);
    flow.driver.down({ x: 400, y: 300 }, { pointerId: 2 });
    flow.driver.cancel({ pointerId: 2 });
    flow.driver.up();
    expect([...seen]).toEqual(['node-drag']);
    expect(steps[0]?.inverse.nodeChanges).toHaveLength(1);
    expect(commands.list().length).toBeGreaterThan(10);
    expect(keymap.bindings().some(({ command }) => command === 'selection.delete')).toBe(true);
    diagnostics.log('topic', 1);
    expect(log).toHaveBeenCalledWith('topic', 1);
  });
});

describe('WP-410, forms and typed ports', () => {
  let renders = 0;
  @Component({
    selector: 'app-field',
    imports: [FormField, Handle],
    template: `<input [formField]="form.name" /><wl-handle type="source" position="right" />{{ count() }}`,
  })
  class Field {
    readonly id = input.required<string>();
    readonly data = input.required<{ name: string }>();
    private readonly flow = injectFlow<Node<{ name: string }>>();
    readonly model = signal({ name: '' });
    readonly form = form(this.model);
    constructor() {
      effect(() => {
        this.model.set({ name: this.data().name });
      });
      effect(() => {
        const { name } = this.model();
        const id = this.id();
        if (this.flow.getNode(id)?.data.name === name) return;
        this.flow.transact(
          () => {
            this.flow.updateNodeData(id, { name });
          },
          { label: 'forms.edit' },
        );
      });
    }
    count(): string {
      renders++;
      return '';
    }
  }
  @Component({ imports: [Wireloom], template: `<wire-loom [nodeTypes]="types" ${bound} />` })
  class Fields extends Page {
    readonly types = { field: Field };
  }

  it('writes a field of a form to the data of its node, and renders no other node', async () => {
    const { flow, page, steps } = await open(Fields, [], ({ nodes, edges }) => {
      nodes.set(
        [1, 2, 3].map((n) => ({ id: `n${String(n)}`, type: 'field', position: { x: n, y: 0 }, data: { name: 'x' } })),
      );
      edges.set([]);
    });
    steps.length = 0;
    renders = 0;
    const field = flow.node('n2').element.querySelector('input');
    if (!field) throw new Error('No field.');
    field.value = 'new';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await flow.settle();
    expect(page.nodes().map(({ data }) => data['name'])).toEqual(['x', 'new', 'x']);
    expect(steps.map(({ meta }) => meta.label)).toEqual(['forms.edit']);
    expect(renders).toBeLessThanOrEqual(2);
  });

  it('refuses a connection in a guard of a directive, which says why itself', async () => {
    const refused = signal<string | null>(null);
    @Directive({ selector: '[appPorts]' })
    class Ports {
      constructor() {
        const { nodes, transactions } = injectFlowRuntime();
        const typeOf = (id: string) => nodes.node(id)?.data['port'];
        transactions.guard({
          canConnect: ({ source, target }) => {
            const fits = typeOf(source) === typeOf(target);
            refused.set(fits ? null : `${String(typeOf(source))} is no ${String(typeOf(target))}`);
            return fits;
          },
        });
      }
    }
    @Component({ imports: [Ports, Wireloom], template: `<wire-loom appPorts ${bound} />` })
    class Typed extends Page {}
    const { flow, page } = await open(Typed, [], ({ nodes, edges }) => {
      edges.set([]);
      nodes.update((all) => all.map((node) => ({ ...node, data: { port: node.id === 'b' ? 'text' : 'number' } })));
    });
    await flow.connect({ source: 'a', target: 'b' });
    expect(page.edges()).toEqual([]);
    expect(refused()).toBe('number is no text');
    await flow.connect({ source: 'a', target: 'o' });
    expect(page.edges()).toHaveLength(1);
    expect(refused()).toBeNull();
  });
});

describe('WP-414, custom elements', () => {
  it('make a flow in a page without Angular, with properties and events, and end it', async () => {
    let application: Promise<ApplicationRef> | undefined;
    class FlowElement extends HTMLElement {
      readonly nodes = signal<Node[]>([]);
      private view: ComponentRef<unknown> | undefined;
      ready: Promise<void> | undefined;
      connectedCallback() {
        application ??= createApplication({ providers: [provideWireloomTesting()] });
        this.ready = application.then(async (app) => {
          this.view = createComponent(Wireloom, {
            environmentInjector: app.injector,
            hostElement: this,
            bindings: [
              inputBinding('nodes', this.nodes),
              outputBinding<Node[]>('nodesChange', (nodes) => {
                this.nodes.set(nodes);
                this.dispatchEvent(new CustomEvent('nodesChange', { detail: nodes }));
              }),
            ],
          });
          app.attachView(this.view.hostView);
          await app.whenStable();
        });
      }
      disconnectedCallback() {
        this.view?.destroy();
      }
    }
    customElements.define('app-flow-element', FlowElement);
    const element = new FlowElement();
    const heard = vi.fn();
    element.addEventListener('nodesChange', heard);
    document.body.append(element);
    await element.ready;
    element.nodes.set([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'from the host' } }]);
    const app = await application;
    await app?.whenStable();
    expect(element.querySelector('.angular-flow__node')?.textContent).toContain('from the host');
    expect(heard).toHaveBeenCalled();
    element.remove();
    expect(app?.viewCount).toBe(0);
    app?.destroy();
  });
});

describe('WP-416, shapes', () => {
  @Component({
    selector: 'app-diamond',
    imports: [Handle],
    template: `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 0L100 50L50 100L0 50Z" /></svg>
      <wl-handle type="target" position="top" /><wl-handle type="source" position="right" />`,
  })
  class Diamond {}
  @Component({ selector: 'app-shapes', imports: [Wireloom], template: `<wire-loom [nodeTypes]="types" ${bound} />` })
  class Shapes extends Page {
    readonly types = { diamond: Diamond };
  }

  it('are node types with handles of their own', async () => {
    const { flow } = await open(Shapes, [], ({ nodes }) => {
      nodes.update((all) => all.map((node) => ({ ...node, type: 'diamond', width: 100, height: 60 })));
    });
    expect(flow.node('a').element.querySelector('path')).not.toBeNull();
    expect(flow.edge('ab').endpoints()).toMatchObject({ sourceX: 103, sourceY: 30, targetX: 650, targetY: -3 });
  });
});

describe('WP-418 and WP-419, agents', () => {
  let tools: ReturnType<typeof injectFlowTools> | undefined;
  @Directive({ selector: '[appBridge]' })
  class Bridge {
    constructor() {
      tools = injectFlowTools();
    }
  }
  @Component({
    imports: [Bridge, Wireloom],
    providers: [provideWireloom(withAgentTools())],
    template: `<wire-loom appBridge ${bound} />`,
  })
  class Served extends Page {}

  it('list the tools with their schemas, run one, and refuse bad input', async () => {
    const { page, steps, flow } = await open(Served);
    const names = tools?.tools().map(({ name }) => name) ?? [];
    expect(tools?.tools().every(({ inputSchema }) => typeof inputSchema === 'object')).toBe(true);
    const add = names.find((name) => /add/i.test(name) && /node/i.test(name)) ?? '';
    const good = await tools?.call(add, { nodes: [{ id: 'new', position: { x: 0, y: 200 }, data: {} }] });
    expect(good).toMatchObject({ ok: true });
    await flow.settle();
    expect(page.nodes()).toHaveLength(4);
    expect(steps[0]?.meta.origin).toBe('agent');
    expect(await tools?.call(add, { nodes: 'all' })).toMatchObject({ ok: false });
  });

  it('take a delta of the shared state as one step, which touches one node', async () => {
    const { flow, page, steps } = await open(Plain);
    const before = page.nodes();
    flow.runtime.transactions.commit(
      { nodeChanges: [{ id: 'o', type: 'position', position: { x: 300, y: 90 } }] },
      { origin: 'agent', label: 'state delta' },
    );
    await flow.settle();
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['agent']);
    expect(page.nodes().map((node, index) => node === before[index])).toEqual([true, false, true]);
  });
});
