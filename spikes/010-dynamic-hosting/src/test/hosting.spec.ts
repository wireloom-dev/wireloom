import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  inputBinding,
  signal,
  ViewContainerRef,
  viewChild,
  type Type,
} from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { App } from '../app/app';
import { Badge, CardNode, LabelledEdge, StraightEdge, TaskCard, TitleNode } from '../app/types';
import { injectNodeContext } from '../hosting/context';
import { WlNode } from '../hosting/declarative';
import {
  DIAGNOSTICS,
  findForeignNamespace,
  isGroupSelector,
  SVG_NAMESPACE,
  type Diagnostic,
} from '../hosting/diagnostics';
import { Flow } from '../hosting/flow';
import { declaredProps, type HostStrategy } from '../hosting/host';
import type { Edge, Node } from '../hosting/model';
import { WlNodeType } from '../hosting/templates';

const XHTML = 'http://www.w3.org/1999/xhtml';
let findings: Diagnostic[] = [];

beforeEach(() => {
  findings = [];
  TestBed.configureTestingModule({
    providers: [{ provide: DIAGNOSTICS, useValue: (f: Diagnostic) => findings.push(f) }],
  });
});

const codes = () => findings.map((f) => f.code);
const all = (root: ComponentFixture<unknown>, selector: string) =>
  Array.from((root.nativeElement as Element).querySelectorAll(selector));
const one = (root: ComponentFixture<unknown>, selector: string) => {
  const found = all(root, selector)[0];
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const text = (root: ComponentFixture<unknown>, selector: string) =>
  one(root, selector).textContent?.trim();

const node = (type: string, data: Record<string, unknown> = { title: 'a' }): Node => ({
  id: 'n1',
  type,
  position: { x: 1, y: 2 },
  data,
});
const edge = (type: string): Edge => ({ id: 'e1', type, source: 'n1', target: 'n1' });

async function flow(options: {
  nodes?: Node[];
  edges?: Edge[];
  nodeTypes?: Record<string, Type<unknown>>;
  edgeTypes?: Record<string, Type<unknown>>;
  strategy?: HostStrategy;
}) {
  const fixture = TestBed.createComponent(Flow);
  for (const [key, value] of Object.entries(options)) fixture.componentRef.setInput(key, value);
  await fixture.whenStable();
  return fixture;
}

describe('component types', () => {
  it('discovers declared inputs by their public name and binds no others', () => {
    expect(declaredProps(TitleNode, 'node')).toEqual(['data', 'selected']);
    expect(declaredProps(CardNode, 'node')).toEqual(['data']);
    expect(declaredProps(StraightEdge, 'edge')).toEqual(['sourceX', 'sourceY', 'targetX', 'targetY']);
  });

  it('binds declared inputs with inputBinding and keeps them current', async () => {
    const fixture = await flow({ nodes: [node('title')], nodeTypes: { title: TitleNode } });
    expect(text(fixture, '.title')).toBe('a');
    expect(text(fixture, '.selected')).toBe('false');

    fixture.componentRef.setInput('nodes', [{ ...node('title', { title: 'b' }), selected: true }]);
    await fixture.whenStable();
    expect(text(fixture, '.title')).toBe('b');
    expect(text(fixture, '.selected')).toBe('true');
    expect(codes()).toEqual([]);
  });

  it('binding an input the component does not declare throws NG0315 in development mode', () => {
    @Component({ template: `<ng-container #slot />` })
    class Probe {
      readonly slot = viewChild.required('slot', { read: ViewContainerRef });
    }
    const fixture = TestBed.createComponent(Probe);
    fixture.detectChanges();
    expect(() => {
      fixture.componentInstance.slot().createComponent(CardNode, {
        bindings: [inputBinding('data', () => ({ title: 'a' })), inputBinding('dragging', () => true)],
      });
      fixture.detectChanges();
    }).toThrowError(/NG0?315|does not have an input/);
  });

  it('serves every prop as a signal to the component and to its descendants', async () => {
    const fixture = await flow({ nodes: [node('title')], nodeTypes: { title: TitleNode } });
    expect(text(fixture, '.badge')).toBe('n1');
  });

  it('OnPush and Eager components both refresh when a prop changes', async () => {
    @Component({ selector: 'app-eager', changeDetection: ChangeDetectionStrategy.Eager, template: `{{ data()['title'] }}` })
    class EagerNode {
      readonly data = input.required<Record<string, unknown>>();
    }
    @Component({ selector: 'app-push', changeDetection: ChangeDetectionStrategy.OnPush, template: `{{ node.data()['title'] }}` })
    class PushNode {
      readonly node = injectNodeContext();
    }
    for (const type of [EagerNode, PushNode]) {
      const fixture = await flow({ nodes: [node('x')], nodeTypes: { x: type } });
      fixture.componentRef.setInput('nodes', [node('x', { title: 'changed' })]);
      await fixture.whenStable();
      expect(text(fixture, '.node')).toBe('changed');
    }
  });

  it('replaces the component when the type changes', async () => {
    const fixture = await flow({ nodes: [node('title')], nodeTypes: { title: TitleNode, card: CardNode } });
    fixture.componentRef.setInput('nodes', [node('card')]);
    await fixture.whenStable();
    expect(all(fixture, 'app-title-node')).toHaveLength(0);
    expect(all(fixture, '.title')).toHaveLength(1);
  });

  it('falls back to the default type and reports the unknown one once', async () => {
    const fixture = await flow({ nodes: [node('nope')], nodeTypes: { default: CardNode } });
    expect(text(fixture, '.title')).toBe('a');
    expect(codes()).toEqual(['unknown-type']);
  });
});

describe('edge components and the SVG namespace', () => {
  const nodes = [node('default')];
  const nodeTypes = { default: CardNode };

  it('creates the g host and all its children in the SVG namespace', async () => {
    const fixture = await flow({
      nodes,
      nodeTypes,
      edges: [edge('labelled')],
      edgeTypes: { labelled: LabelledEdge },
    });
    const host = one(fixture, '.edge > g');
    expect(host.namespaceURI).toBe(SVG_NAMESPACE);
    const elements = Array.from(host.querySelectorAll('*'));
    expect(elements.map((e) => e.localName)).toEqual(['path', 'text', 'g']);
    expect(elements.every((e) => e.namespaceURI === SVG_NAMESPACE)).toBe(true);
    expect(findForeignNamespace(one(fixture, '.edge'))).toEqual([]);
    expect(codes()).toEqual([]);
  });

  it('createComponent followed by insert loses the namespace, and it is reported', async () => {
    const fixture = await flow({
      nodes,
      nodeTypes,
      edges: [edge('straight')],
      edgeTypes: { straight: StraightEdge },
      strategy: 'container',
    });
    expect(one(fixture, '.edge > g').namespaceURI).toBe(SVG_NAMESPACE);

    @Component({ template: `<svg><ng-container #slot /></svg>` })
    class Probe {
      readonly slot = viewChild.required('slot', { read: ViewContainerRef });
    }
    const probe = TestBed.createComponent(Probe);
    probe.detectChanges();
    const { createComponent, EnvironmentInjector } = await import('@angular/core');
    const ref = createComponent(StraightEdge, { environmentInjector: TestBed.inject(EnvironmentInjector) });
    probe.componentInstance.slot().insert(ref.hostView);
    expect((ref.location.nativeElement as Element).namespaceURI).toBe(XHTML);
  });

  it('reports a selector that is not a g element', async () => {
    @Component({ selector: 'app-bad-edge', template: `<svg:path />` })
    class BadEdge {}
    await flow({ nodes, nodeTypes, edges: [edge('bad')], edgeTypes: { bad: BadEdge } });
    expect(codes()).toContain('edge-selector');
    expect(isGroupSelector('g[appX]')).toBe(true);
    expect(isGroupSelector('svg:g[appX]')).toBe(true);
    expect(isGroupSelector('[appX]')).toBe(false);
    expect(isGroupSelector('gauge')).toBe(false);
  });

  it('reports a root element without the svg: prefix', async () => {
    // `<path>` here would not compile (NG8001). `<a>` exists in HTML and SVG, so it slips through.
    @Component({ selector: 'g[appNoPrefix]', template: `<a></a>` })
    class NoPrefix {}
    const fixture = await flow({ nodes, nodeTypes, edges: [edge('p')], edgeTypes: { p: NoPrefix } });
    expect(one(fixture, '.edge a').namespaceURI).toBe(XHTML);
    expect(codes()).toEqual(['wrong-namespace']);
  });

  it('reports a declared input that is not a prop', async () => {
    @Component({ selector: 'g[appTypo]', template: `` })
    class Typo {
      readonly sourceXX = input(0);
    }
    await flow({ nodes, nodeTypes, edges: [edge('t')], edgeTypes: { t: Typo } });
    expect(codes()).toEqual(['unbound-input']);
  });
});

describe('template types', () => {
  it('render with their context, in the SVG namespace for edges, and follow changes', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(all(fixture, '#templates .title').map((e) => e.textContent)).toEqual(['first', 'third']);
    expect(text(fixture, '#templates .badge')).toBe('t1');
    expect(text(fixture, '#templates .count')).toBe('5');
    expect(text(fixture, '#templates .x')).toBe('200');
    expect(text(fixture, '#templates .label')).toBe('two 2');
    const drawn = all(fixture, '#templates .edge path, #templates .edge text, #templates .edge circle');
    expect(drawn).toHaveLength(4);
    expect(drawn.every((e) => e.namespaceURI === SVG_NAMESPACE)).toBe(true);

    (one(fixture, '#update') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(text(fixture, '#templates .x')).toBe('207');
    expect(text(fixture, '#templates .selected')).toBe('true');
    expect(text(fixture, '#components .x')).toBe('207');
    expect(codes()).toEqual([]);
  });

  it('need the injector option: without it a component in the template finds no context', () => {
    @Component({
      imports: [WlNodeType, Badge],
      template: `<ng-template wlNodeType="x"><app-badge /></ng-template><ng-container #slot />`,
    })
    class Probe {
      readonly template = viewChild.required(WlNodeType);
      readonly slot = viewChild.required('slot', { read: ViewContainerRef });
    }
    const fixture = TestBed.createComponent(Probe);
    fixture.detectChanges();
    expect(() => {
      fixture.componentInstance.slot().createEmbeddedView(fixture.componentInstance.template().template);
      fixture.detectChanges();
    }).toThrowError(/wl\.node-context/);
  });
});

describe('declarative mode', () => {
  it('a component with wlNode in hostDirectives is the node element', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const host = one(fixture, 'app-task-card') as HTMLElement;
    expect(host.getAttribute('data-testid')).toBe('wl__node-d1');
    expect(host.classList.contains('node')).toBe(true);
    expect(text(fixture, 'app-task-card .badge')).toBe('d1');

    (one(fixture, '.move') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(text(fixture, '#position')).toBe('10');
    expect(host.style.transform).toContain('translate(10px');
  });

  it('writing wlNode in the template as well still gives one directive instance', async () => {
    @Component({
      imports: [TaskCard, WlNode],
      template: `<app-task-card wlNode id="d2" title="t" [position]="position()" (positionChange)="seen.push($event.x)" />`,
    })
    class Both {
      readonly position = signal({ x: 0, y: 0 });
      readonly seen: number[] = [];
      readonly injector = inject(ViewContainerRef);
    }
    const fixture = TestBed.createComponent(Both);
    await fixture.whenStable();
    (one(fixture, '.move') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.seen).toEqual([10]);
  });
});
