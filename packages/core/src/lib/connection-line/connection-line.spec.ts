import { Component, TemplateRef, computed, inject, input, signal, viewChild } from '@angular/core';
import {
  getStraightPath,
  type ConnectionInProgress,
  type ConnectionLineType,
  type EdgeMarkerType,
  type InternalNode,
  type StyleDeclarations,
} from '@wireloom/kernel';
import { ConnectionState, WlFlow } from '@wireloom/primitives';
import { render, renderOnServer, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { ConnectionLineRegistry } from '../types/connection-line-registry';
import { ConnectionLine } from './connection-line';
import { ConnectionLineTemplate } from './index';

@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly state = inject(ConnectionState);
}

@Component({
  selector: 'g[appLine]',
  template: '<svg:text>{{ status() }} {{ toX() }} {{ connection().fromNode.id }}</svg:text>',
})
class CustomLine {
  readonly connectionStatus = input<'valid' | 'invalid' | null>();
  readonly toX = input.required<number>();
  readonly connection = input.required<ConnectionInProgress>();
  readonly unrelated = input('own');
  protected readonly status = computed(() => `${String(this.connectionStatus())} ${this.unrelated()}`);
}

@Component({
  selector: 'app-page',
  imports: [ConnectionLineTemplate, Probe, Wireloom],
  template: `
    <wire-loom
      id="flow"
      [nodes]="nodes"
      [nodesConnectable]="connectable()"
      [connectionLineType]="type()"
      [connectionLineStyle]="style()"
      [connectionLineContainerStyle]="containerStyle()"
      [connectionLineClass]="lineClass()"
      [connectionLineMarkerStart]="start()"
      [connectionLineMarkerEnd]="end()"
      [connectionLineComponent]="component()"
      defaultMarkerColor="red"
    >
      <app-probe />
      @if (template()) {
        <ng-template
          wlConnectionLine
          let-connection
          let-path="path"
          let-x="toX"
          let-fromX="fromX"
          let-fromY="fromY"
          let-toY="toY"
          let-status="connectionStatus"
        >
          <svg:path class="mine" [attr.d]="path" [attr.data-to]="x" [attr.data-status]="status" />
          <svg:text>{{ connection.fromNode.id }} {{ fromX }} {{ fromY }} {{ toY }}</svg:text>
        </ng-template>
      }
    </wire-loom>
  `,
})
class Page {
  protected readonly nodes = [testNode('a', 0, 0)];
  readonly connectable = signal(true);
  readonly type = signal<ConnectionLineType>('straight');
  readonly style = signal<StyleDeclarations | undefined>(undefined);
  readonly containerStyle = signal<StyleDeclarations | undefined>(undefined);
  readonly lineClass = signal<string | undefined>(undefined);
  readonly start = signal<EdgeMarkerType | undefined>(undefined);
  readonly end = signal<EdgeMarkerType | undefined>(undefined);
  readonly component = signal<typeof CustomLine | undefined>(undefined);
  readonly template = signal(false);
  readonly probe = viewChild.required(Probe);
}

const connecting = (fields: Partial<ConnectionInProgress> = {}): ConnectionInProgress => ({
  inProgress: true,
  isValid: null,
  from: { x: 50, y: 39 },
  fromHandle: { id: null, nodeId: 'a', type: 'source', position: 'bottom', x: 49, y: 38, width: 2, height: 2 },
  fromPosition: 'bottom',
  fromNode: testNode('a', 0, 0) as InternalNode,
  to: { x: 300, y: 200 },
  toHandle: null,
  toPosition: 'top',
  toNode: null,
  pointer: { x: 300, y: 200 },
  ...fields,
});

async function setup() {
  const page = await render(Page);
  const { state } = page.component.probe();
  return {
    ...page,
    line: () => page.host.querySelector('.angular-flow__connectionline'),
    show: async (fields?: Partial<ConnectionInProgress>) => {
      state.set(connecting(fields));
      await page.fixture.whenStable();
    },
  };
}
const [straight] = getStraightPath({ sourceX: 50, sourceY: 39, targetX: 300, targetY: 200 });

describe('the line', () => {
  it('has the elements and classes of upstream, and only while a connection is made', async () => {
    const { component, element, fixture, line, show } = await setup();
    expect(line()).toBeNull();
    await show();
    expect(line()?.classList.contains('angular-flow__container')).toBe(true);
    const group = element('.angular-flow__connectionline > g');
    expect(group.getAttribute('class')).toBe('angular-flow__connection');
    const path = element('g.angular-flow__connection > path.angular-flow__connection-path');
    expect([path.getAttribute('d'), path.getAttribute('fill'), path.hasAttribute('marker-end')]).toEqual([
      straight,
      'none',
      false,
    ]);
    await show({ isValid: true });
    expect(group.getAttribute('class')).toBe('angular-flow__connection valid');
    await show({ isValid: false });
    expect(group.getAttribute('class')).toBe('angular-flow__connection invalid');
    component.connectable.set(false);
    await fixture.whenStable();
    expect(line()?.querySelector('g') ?? null).toBeNull();
  });

  it('takes its type, styles and class from the flow', async () => {
    const { component, element, show } = await setup();
    component.type.set('smoothstep');
    component.style.set({ stroke: 'red', strokeWidth: 3 });
    component.containerStyle.set({ opacity: 0.5 });
    component.lineClass.set('mine');
    await show();
    const path = element('.angular-flow__connection-path');
    expect(path.getAttribute('d')).not.toBe(straight);
    expect(path.getAttribute('style')).toMatch(/stroke: red; stroke-width: 3/);
    expect(path.classList.contains('mine')).toBe(true);
    expect(element('.angular-flow__connectionline').style.opacity).toBe('0.5');
  });

  it('draws the markers of the flow, with ids that no edge has', async () => {
    const { component, element, fixture, host, show } = await setup();
    component.start.set({ type: 'arrow' });
    component.end.set({ type: 'arrowclosed', color: 'blue' });
    await show();
    const path = element('.angular-flow__connection-path');
    const ids = [...host.querySelectorAll('.angular-flow__connectionline marker')].map(({ id }) => id);
    expect(ids).toHaveLength(2);
    expect(ids.every((id) => id.startsWith('flow__connectionline__'))).toBe(true);
    const urls = [path.getAttribute('marker-start'), path.getAttribute('marker-end')];
    expect(urls.map((url) => url?.slice(6, -2)).sort()).toEqual([...ids].sort());
    const colors = [...host.querySelectorAll<SVGElement>('.angular-flow__connectionline polyline')].map(
      ({ style }) => style.stroke,
    );
    expect(colors.sort()).toEqual(['blue', 'red']);

    component.start.set(undefined);
    component.end.set('own-marker');
    await fixture.whenStable();
    expect(path.getAttribute('marker-end')).toBe("url('#own-marker')");
    component.end.set({ type: 'unknown' as 'arrow' });
    await fixture.whenStable();
    expect(host.querySelector('.angular-flow__connectionline marker')).toBeNull();
  });

  it('is a component of the application, which gets the state of the connection', async () => {
    const { component, element, host, show } = await setup();
    component.component.set(CustomLine);
    await show({ isValid: true });
    expect(element('g.angular-flow__connection > g > text').textContent).toBe('valid own 300 a');
    await show({ to: { x: 310, y: 200 }, isValid: false });
    expect(element('g.angular-flow__connection text').textContent).toBe('invalid own 310 a');
    expect(host.querySelector('.angular-flow__connection-path')).toBeNull();
  });

  it('is a template of the application, which gets the same', async () => {
    const { component, element, fixture, host, show } = await setup();
    component.template.set(true);
    await show({ isValid: false });
    const path = element('g.angular-flow__connection > path.mine');
    expect([path.getAttribute('d'), path.dataset['to'], path.dataset['status']]).toEqual([straight, '300', 'invalid']);
    expect(element('g.angular-flow__connection > text').textContent).toBe('a 50 39 200');
    component.template.set(false);
    await fixture.whenStable();
    expect(host.querySelector('.mine')).toBeNull();
    expect(host.querySelector('.angular-flow__connection-path')).not.toBeNull();
  });

  it('is not there on the server', async () => {
    expect(await renderOnServer(Page)).not.toContain('connectionline');
  });
});

@Component({
  selector: 'app-line-only',
  imports: [ConnectionLine, WlFlow],
  template: '<div wlFlow><svg wlKitConnectionLine></svg></div>',
  providers: [ConnectionLineRegistry],
})
class LineOnly {}

it('the line is empty where nobody connects, also on the server', async () => {
  const html = await renderOnServer(LineOnly);
  expect(html).toContain('angular-flow__connectionline');
  expect(html).not.toContain('<path');
});

@Component({
  imports: [ConnectionLineTemplate],
  providers: [ConnectionLineRegistry],
  template: `
    @if (shown()) {
      <ng-template wlConnectionLine />
    }
  `,
})
class TemplatePage {
  readonly shown = signal(true);
}

it('ng-template[wlConnectionLine] is registered while it exists', async () => {
  const { component, fixture } = await render(TemplatePage);
  const registry = fixture.debugElement.injector.get(ConnectionLineRegistry);
  expect(registry.view()).toBeInstanceOf(TemplateRef);
  expect(ConnectionLineTemplate.ngTemplateContextGuard(null as never, {})).toBe(true);
  component.shown.set(false);
  await fixture.whenStable();
  expect(registry.view()).toBeUndefined();
});
