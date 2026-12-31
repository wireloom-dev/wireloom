// How an agent sets up the canvas of a flow: its options, its background, its minimap and its controls.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideWireloom } from '@wireloom/core';
import type { FlowToolResult } from '@wireloom/kernel';
import { EdgeLayer, provideEdgeLayer, type EdgeRendererChoice, type EdgeRendererName } from '@wireloom/primitives';
import { withAgentCode } from '@wireloom/primitives/agent-code';
import {
  withAgentTools,
  type AgentFunctions,
  type AgentToolOptions,
  type FlowToolCall,
} from '@wireloom/primitives/agent-tools';
import { render, renderOnServer } from '../../primitives/src/lib/testing-internal';
import { withAgentSettings, type AgentSettings, type AgentSettingsChange } from './public-api';
import { optionSchemas } from './setting-schemas';
import { Inside, Page, openPage } from './settings-page.test-d';

const messagesOf = (answer: FlowToolResult): string[] =>
  answer.ok
    ? []
    : (answer.error.issues ?? []).map(({ path, message }) => `${path}${message.replace(/^"([^"]*)":/, '$1')}`);
const styleOf = (element: HTMLElement | undefined, name: string): string | undefined =>
  element?.style.getPropertyValue(name);
const colorOf = (element: HTMLElement | undefined) => styleOf(element, '--xy-background-pattern-color-props');

describe('the background', () => {
  it('is added when the application has none, changed, hidden, and taken away', async () => {
    const { set, get, all } = await openPage(false);
    expect(await get()).toMatchObject({ backgrounds: [], minimap: null, controls: null, changed: [] });

    const input = { backgrounds: [{ variant: 'cross', color: '#ff6b4f', bgColor: 'navy', gap: [40, 20] }] };
    expect(await set(input)).toEqual({ changed: ['backgrounds'], skipped: [] });
    const [background] = all('wl-background');
    expect(all('wl-background')).toHaveLength(1);
    expect(colorOf(background)).toBe('#ff6b4f');
    expect(styleOf(background, '--xy-background-color-props')).toBe('navy');
    expect(background?.querySelector('pattern')?.getAttribute('width')).toBe('40');
    expect(background?.querySelector('pattern')?.getAttribute('height')).toBe('20');
    expect(background?.querySelector('path')?.classList.contains('cross')).toBe(true);

    await set({ backgrounds: [{ color: 'teal' }] });
    // The same element, and what was not named stays.
    expect(all('wl-background')).toEqual([background]);
    expect(colorOf(background)).toBe('teal');
    expect((await get())['backgrounds']).toEqual([
      expect.objectContaining({ variant: 'cross', color: 'teal', bgColor: 'navy', gap: [40, 20], hidden: false }),
    ]);

    await set({ backgrounds: [{ hidden: true }] });
    expect(all('wl-background')).toHaveLength(0);
    await set({ backgrounds: [{ hidden: false }] });
    expect(colorOf(all('wl-background')[0])).toBe('teal');
    await set({ reset: ['backgrounds'] });
    expect(all('wl-background')).toHaveLength(0);
  });

  it('of the application is changed in its place, and gets its own look back', async () => {
    const { set, all, get } = await openPage(true);
    const [fine, coarse] = all('wl-background');
    await set({ backgrounds: [{ color: 'teal' }, { id: 'coarse', hidden: true }, { id: 'third', variant: 'dots' }] });
    expect(all('wl-background')).toHaveLength(3);
    // Without an id it is the first one.
    expect(colorOf(fine)).toBe('teal');
    expect(colorOf(coarse)).toBe('');
    expect(fine?.style.display).toBe('');
    expect(coarse?.style.display).toBe('none');
    const { backgrounds } = (await get()) as { backgrounds: { id: string; hidden: boolean }[] };
    expect(backgrounds.map(({ id, hidden }) => [id, hidden])).toEqual([
      ['fine', false],
      ['coarse', true],
      ['third', false],
    ]);
    await set({ reset: ['all'] });
    expect(all('wl-background')).toEqual([fine, coarse]);
    expect(colorOf(fine)).toBe('gray');
    expect(coarse?.style.display).toBe('');
  });

  it('is not put in the place of one that the application has taken away', async () => {
    const { set, all, component, fixture } = await openPage(true);
    await set({ backgrounds: [{ color: 'teal' }], minimap: { width: 100 } });
    component.parts.set(false);
    await fixture.whenStable();
    expect(all('wl-background, wl-minimap')).toHaveLength(0);
    component.parts.set(true);
    await fixture.whenStable();
    expect(colorOf(all('wl-background')[0])).toBe('teal');
  });

  it('that an agent has added makes way for one of the application', async () => {
    const { set, all, component, fixture } = await openPage(false);
    await set({ minimap: { width: 100 }, controls: {} });
    expect(all('wl-minimap')).toHaveLength(1);
    component.parts.set(true);
    await fixture.whenStable();
    expect(all('wl-minimap')).toHaveLength(1);
    expect(all('wl-controls')).toHaveLength(1);
    expect(all('wl-minimap svg')[0]?.getAttribute('width')).toBe('100');
  });
});

describe('the minimap and the controls', () => {
  it('are changed like the inputs of the template would', async () => {
    const { set, get, all } = await openPage(true);
    // A function of the application is not shown to an agent.
    expect((await get())['minimap']).not.toHaveProperty('nodeColor');
    await set({
      minimap: { position: 'top-left', width: 120, height: 90, nodeColor: 'teal', maskColor: '#0008', pannable: true },
      controls: { orientation: 'horizontal', position: 'top-right', showInteractive: false },
    });
    const [minimap] = all('wl-minimap');
    expect([...(minimap?.classList ?? [])]).toEqual(expect.arrayContaining(['top', 'left']));
    expect(minimap?.querySelector('svg')?.getAttribute('width')).toBe('120');
    expect(minimap?.querySelector('svg')?.getAttribute('tabindex')).toBe('0');
    expect(styleOf(minimap, '--xy-minimap-mask-background-color-props')).toBe('#0008');
    expect(styleOf(minimap, '--xy-minimap-node-background-color-props')).toBe('teal');
    const [controls] = all('wl-controls');
    expect([...(controls?.classList ?? [])]).toEqual(expect.arrayContaining(['horizontal', 'top', 'right']));
    expect(controls?.querySelectorAll('button')).toHaveLength(3);
    expect(await get()).toMatchObject({
      minimap: { nodeColor: 'teal', width: 120 },
      controls: { showInteractive: false },
      changed: ['minimap', 'controls'],
    });
  });

  it('are added when they are missing', async () => {
    const { set, all } = await openPage(false);
    await set({ minimap: {}, controls: { showZoom: false } });
    expect(all('wl-minimap')).toHaveLength(1);
    expect(all('wl-controls button')).toHaveLength(2);
    await set({ minimap: { hidden: true }, controls: { hidden: true } });
    expect(all('wl-minimap, wl-controls')).toHaveLength(0);
  });
});

describe('the options', () => {
  it('are set above the inputs of the template until they are reset', async () => {
    const { set, get, option, element } = await openPage(false);
    await set({ options: { forceColorMode: 'dark', minZoom: 0.1, snapToGrid: true, snapGrid: [25, 25] } });
    expect(element('wire-loom').classList.contains('dark')).toBe(true);
    expect(option('minZoom')).toBe(0.1);
    expect(option('snapGrid')).toEqual([25, 25]);
    expect(await get()).toMatchObject({
      options: { forceColorMode: 'dark', minZoom: 0.1, maxZoom: 2, snapToGrid: true },
      changed: ['forceColorMode', 'minZoom', 'snapToGrid', 'snapGrid'],
    });
    await set({ reset: ['forceColorMode', 'minZoom'] });
    expect(element('wire-loom').classList.contains('dark')).toBe(false);
    expect(option('minZoom')).toBe(0.2);
    expect(option('snapToGrid')).toBe(true);
    await set({ reset: ['options'], options: { maxZoom: 8 } });
    expect(option('snapToGrid')).toBe(false);
    expect(option('maxZoom')).toBe(8);
  });

  it('take what every edge has from the application, and change only what is named', async () => {
    const { set, option, get } = await openPage(false);
    await set({
      options: {
        defaultEdgeOptions: { type: 'step', style: { stroke: 'teal', opacity: 0.5 }, markerEnd: { type: 'arrow' } },
      },
    });
    await set({ options: { defaultEdgeOptions: { style: { 'stroke-width': null } } } });
    // `deletable` is a rule of the application. An agent neither changes nor sees it.
    expect(option('defaultEdgeOptions')).toEqual({
      deletable: false,
      type: 'step',
      style: { stroke: 'teal', opacity: 0.5 },
      markerEnd: { type: 'arrow' },
    });
    expect(((await get())['options'] as Record<string, object>)['defaultEdgeOptions']).not.toHaveProperty('deletable');
    await set({ options: { connectionLineStyle: { stroke: 'teal' } } });
    await set({ options: { connectionLineStyle: { strokeWidth: 4 } } });
    expect(option('connectionLineStyle')).toEqual({ stroke: 'teal', strokeWidth: 4 });
    await set({ reset: ['all'] });
    expect(option('defaultEdgeOptions')).toEqual({ deletable: false, style: { stroke: 'red', strokeWidth: 3 } });
    expect(option('connectionLineStyle')).toBeUndefined();
  });

  it('lock and unlock like the button of the controls', async () => {
    const { set, option, options } = await openPage(false);
    await set({ options: { nodesDraggable: false } });
    expect(option('nodesDraggable')).toBe(false);
    options.setInteractivity({ nodesDraggable: true });
    expect(option('nodesDraggable')).toBe(true);
    await set({ options: { nodesDraggable: false } });
    expect(option('nodesDraggable')).toBe(false);
  });

  it('each have a schema that takes what the flow has by itself', async () => {
    const { get, set } = await openPage(false);
    const { options } = (await get()) as { options: Record<string, unknown> };
    // The style of an edge is what an application may write in more ways than an agent.
    const others = Object.fromEntries(Object.entries(options).filter(([name]) => name !== 'defaultEdgeOptions'));
    expect(Object.keys(others).length).toBeGreaterThan(35);
    expect(Object.keys(optionSchemas)).toEqual(expect.arrayContaining(Object.keys(others)));
    expect((await set({ options: others }))['skipped']).toEqual([]);
  });
});

describe('what an agent may not set', () => {
  it.each<[string, object, RegExp]>([
    [
      'an address',
      { backgrounds: [{ bgColor: 'url(https://example.com/x)' }] },
      /backgrounds\/0\/bgColor must not use url/,
    ],
    ['an address in the minimap', { minimap: { maskColor: 'url(//x)' } }, /minimap\/maskColor must not use url/],
    ['an address in an option', { options: { defaultMarkerColor: 'url(//x)' } }, /defaultMarkerColor must not use url/],
    ['more than a colour', { minimap: { bgColor: 'red; position: fixed' } }, /minimap\/bgColor may hold only/],
    [
      'an address in the style of every edge',
      { options: { defaultEdgeOptions: { style: { stroke: 'url(//x)' } } } },
      /options\/defaultEdgeOptions\/style\/stroke must not use url/,
    ],
    [
      'the place of the line while connecting',
      { options: { connectionLineStyle: { position: 'fixed' } } },
      /options\/connectionLineStyle\/position is not a property/,
    ],
    ['a type of edge nothing draws', { options: { defaultEdgeOptions: { type: 'nope' } } }, /defaultEdgeOptions\/type/],
    ['a rule for every edge', { options: { defaultEdgeOptions: { deletable: true } } }, /deletable/],
    ['a guard', { options: { isValidConnection: true } }, /isValidConnection/],
    ['how keyboards are used', { options: { disableKeyboardA11y: true } }, /disableKeyboardA11y/],
    ['an id that leaves its place', { backgrounds: [{ id: 'x) url(y' }] }, /backgrounds\/0\/id may hold only/],
    ['limits that cross', { options: { minZoom: 3 } }, /minZoom is 3, above maxZoom, 2/],
    ['a setting that does not exist', { reset: ['colour'] }, /has no setting "colour"/],
    ['a background without end', { backgrounds: [{ gap: 0 }] }, /gap/],
  ])('%s', async (_, input, message) => {
    const { call, canvas, all, option } = await openPage(false);
    const good: AgentSettingsChange = { options: { snapToGrid: true, nodesDraggable: false }, controls: {} };
    const answer = await call('flow_setSettings', {
      ...good,
      ...input,
      options: { ...good.options, ...(input as AgentSettingsChange).options },
    });
    expect(answer).toMatchObject({ ok: false });
    expect(messagesOf(answer).join('\n')).toMatch(message);
    // All of it or nothing.
    expect(canvas.settings()).toEqual({});
    expect(option('snapToGrid')).toBe(false);
    expect(option('nodesDraggable')).toBe(true);
    expect(all('wl-background, wl-minimap, wl-controls')).toHaveLength(0);
  });

  it('is more than ten backgrounds, also one by one', async () => {
    const { set, call } = await openPage(false);
    const ids = Array.from({ length: 10 }, (_, index) => ({ id: `b${String(index)}` }));
    await set({ backgrounds: ids });
    expect(messagesOf(await call('flow_setSettings', { backgrounds: [{ id: 'one-more' }] }))).toEqual([
      '/backgrounds there may be at most 10',
    ]);
  });

  it('is what lets the user do more, unless the application agrees', async () => {
    const asked: unknown[] = [];
    let answer = false;
    const confirm = ({ input }: { input: unknown }): boolean => {
      asked.push(input);
      return answer;
    };
    const { call, component, fixture, option } = await openPage(false, { confirm });
    component.draggable.set(false);
    await fixture.whenStable();
    const unlock = { options: { nodesDraggable: true } };
    expect(await call('flow_setSettings', unlock)).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(option('nodesDraggable')).toBe(false);
    answer = true;
    await call('flow_setSettings', unlock);
    expect(option('nodesDraggable')).toBe(true);
    expect(asked).toEqual([unlock, unlock]);

    // Nobody is asked for what allows nothing more.
    for (const options of [{ nodesConnectable: false }, { deleteKeyCode: null }, { connectionMode: 'strict' }]) {
      await call('flow_setSettings', { options, backgrounds: [{ color: 'red' }] });
    }
    expect(asked).toHaveLength(2);
    await call('flow_setSettings', { options: { deleteKeyCode: 'Delete' } });
    expect(asked).toHaveLength(3);
  });
});

describe('full access', () => {
  const full = { access: 'full' } as const;

  it('sets what a developer sets, and gives it back', async () => {
    const { set, get, option, all } = await openPage(true, full);
    const before = await get();
    await set({
      options: {
        nodeOrigin: [0.5, 0.5],
        keyScope: 'element',
        nodesFocusable: false,
        disableKeyboardA11y: true,
        noDragClass: 'still',
        connectionLineClass: 'mine',
        connectionLineContainerStyle: { filter: 'blur(1px)' },
        connectionLineMarkerEnd: { type: 'arrow' },
        ariaLabelConfig: { 'controls.ariaLabel': 'Steuerung' },
        defaultEdgeOptions: { class: 'hot', style: { filter: 'url(#glow)' } },
      },
      backgrounds: [{ patternClass: 'faint', bgColor: 'url(#paint)' }],
      minimap: { nodeClass: 'dot', ariaLabel: 'Karte' },
    });
    expect(option('nodeOrigin')).toEqual([0.5, 0.5]);
    expect(option('noDragClass')).toBe('still');
    expect(option('connectionLineContainerStyle')).toEqual({ filter: 'blur(1px)' });
    expect(option('connectionLineMarkerEnd')).toEqual({ type: 'arrow' });
    // What the application says for every edge stays.
    expect(option('defaultEdgeOptions')).toMatchObject({ deletable: false, class: 'hot' });
    expect(all('wl-background .faint')).toHaveLength(1);
    expect(all('.angular-flow__minimap-node.dot')).toHaveLength(2);
    expect(all('wl-minimap title')[0]?.textContent).toBe('Karte');
    expect(all('wl-controls')[0]?.getAttribute('aria-label')).toBe('Steuerung');

    await set({ options: { ariaLabelConfig: { 'minimap.ariaLabel': 'Plan' }, connectionLineMarkerEnd: null } });
    expect(option('ariaLabelConfig')).toEqual({ 'controls.ariaLabel': 'Steuerung', 'minimap.ariaLabel': 'Plan' });
    expect(option('connectionLineMarkerEnd')).toBe('');
    await set({ reset: ['all'] });
    expect(await get()).toEqual(before);
  });

  it('takes a marker away that the application has set', async () => {
    const { set, option, options } = await openPage(false, full);
    options.connect({
      connectionLineMarkerStart: () => 'mine',
      connectionLineContainerStyle: () => ({ opacity: 0.5 }),
    });
    expect(option('connectionLineMarkerStart')).toBe('mine');
    await set({ options: { connectionLineMarkerStart: null, connectionLineContainerStyle: null } });
    expect(option('connectionLineMarkerStart')).toBe('');
    expect(option('connectionLineContainerStyle')).toEqual({});
    await set({ reset: ['options'] });
    expect(option('connectionLineMarkerStart')).toBe('mine');
  });

  it('has a text only where the library has one, and no code', async () => {
    const { call } = await openPage(false, full);
    const options = {
      ariaLabelConfig: { 'node.ariaLabel': 'x', toString: 'x', 'command.graph.remove': 'Weg damit' },
      defaultEdgeOptions: { domAttributes: { onclick: 'alert(1)' } },
    };
    expect(messagesOf(await call('flow_setSettings', { options })).map((text) => text.split(' ')[0])).toEqual([
      '/options/defaultEdgeOptions/domAttributes/onclick',
      '/options/ariaLabelConfig/node.ariaLabel',
      '/options/ariaLabelConfig/toString',
    ]);
  });

  it('asks before every edge may be changed by the user', async () => {
    const confirm = vi.fn(() => false);
    const { call, set } = await openPage(false, { ...full, confirm });
    await set({ options: { defaultEdgeOptions: { deletable: false } } });
    expect(confirm).not.toHaveBeenCalled();
    await call('flow_setSettings', { options: { defaultEdgeOptions: { deletable: true } } });
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('is off by default', async () => {
    const { call, tools } = await openPage(true);
    for (const options of [{ nodeOrigin: [0, 0] }, { noDragClass: 'x' }, { edgeRenderer: 'svg' }]) {
      expect((await call('flow_setSettings', { options })).ok).toBe(false);
    }
    expect((await call('flow_setSettings', { minimap: { nodeClass: 'dot' } })).ok).toBe(false);
    expect(JSON.stringify(tools.tools())).not.toContain('edgeRenderer');
  });
});

describe('the renderer of the edges', () => {
  /** A layer that can be chosen and draws nothing. */
  class Layer extends EdgeLayer {
    readonly current = signal<EdgeRendererName>('canvas');
    override draws(): boolean {
      return false;
    }
    override create(): null {
      return null;
    }
    override choiceOf(): EdgeRendererChoice {
      return { available: ['svg', 'canvas'], current: this.current };
    }
  }

  it('is changed, refused when it is not installed, and given back', async () => {
    const layer = new Layer();
    const { set, get, call } = await openPage(false, { access: 'full' }, [provideEdgeLayer(() => layer)]);
    await set({ options: { edgeRenderer: 'svg' } });
    expect(layer.current()).toBe('svg');
    expect(await get()).toMatchObject({ options: { edgeRenderer: 'svg' }, changed: ['edgeRenderer'] });
    expect(messagesOf(await call('flow_setSettings', { options: { edgeRenderer: 'webgl' } }))).toEqual([
      '/options/edgeRenderer can only be svg or canvas here',
    ]);
    // A change that is refused for something else leaves it alone.
    const wrong = { options: { edgeRenderer: 'canvas', minZoom: 5, maxZoom: 1 } };
    expect((await call('flow_setSettings', wrong)).ok).toBe(false);
    expect(layer.current()).toBe('svg');
    await set({ reset: ['edgeRenderer'] });
    expect(layer.current()).toBe('canvas');
  });

  it('is SVG without a renderer', async () => {
    const { call } = await openPage(false, { access: 'full' });
    expect(messagesOf(await call('flow_setSettings', { options: { edgeRenderer: 'webgl' } }))).toEqual([
      '/options/edgeRenderer can only be svg here',
    ]);
  });
});

describe('the functions of the application', () => {
  const functions: AgentFunctions = {
    isValidConnection: {
      onlyB: { description: 'Only connections to b.', run: ({ target }) => target === 'b' },
    },
    nodeColor: { byId: { description: 'a is red.', run: ({ id }) => (id === 'a' ? 'red' : 'blue') } },
    nodeClass: { marked: { description: 'Marks a.', run: ({ id }) => (id === 'a' ? 'is-a' : '') } },
  };

  it('are chosen by name, saved by name, and given back', async () => {
    const { set, get, option, canvas, all } = await openPage(false, { functions });
    await set({ options: { isValidConnection: 'onlyB' }, minimap: { nodeColor: 'byId', nodeClass: 'marked' } });
    expect(option('isValidConnection')).toBe(functions.isValidConnection?.['onlyB']?.run);
    expect(await get()).toMatchObject({ options: { isValidConnection: 'onlyB' } });
    expect(all('.angular-flow__minimap-node.is-a')).toHaveLength(1);
    expect(canvas.settings()).toEqual({
      options: { isValidConnection: 'onlyB' },
      minimap: { nodeColor: 'byId', nodeClass: 'marked' },
    });
    await set({ minimap: { nodeColor: 'teal' } });
    expect(styleOf(all('wl-minimap')[0], '--xy-minimap-node-background-color-props')).toBe('teal');
    await set({ reset: ['all'] });
    expect(option('isValidConnection')).toBeUndefined();
  });

  it('are told to the agent, and it cannot name another one', async () => {
    const { call, tools } = await openPage(false, { functions });
    const text = JSON.stringify(tools.tools());
    expect(text).toContain('onlyB: Only connections to b.');
    expect(text).toContain('byId: a is red.');
    for (const name of ['toString', '() => true', '']) {
      expect((await call('flow_setSettings', { options: { isValidConnection: name } })).ok).toBe(false);
    }
    // Without a function for it there is no such setting.
    expect((await call('flow_setSettings', { options: { beforeDelete: 'onlyB' } })).ok).toBe(false);
  });

  it('take the place of a rule only when the application agrees', async () => {
    const confirm = vi.fn(() => false);
    const { call, option } = await openPage(false, { functions, confirm });
    await call('flow_setSettings', { options: { isValidConnection: 'onlyB' } });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(option('isValidConnection')).toBeUndefined();
  });
});

describe('functions an agent writes', () => {
  const code = (text: string) => ({ code: text });
  const connection = { source: 'a', target: 'b', sourceHandle: null, targetHandle: null };
  const withCode = (options: AgentToolOptions = {}) => openPage(false, options, [], withAgentCode());

  it('are used, saved as text, and given back', async () => {
    const { set, get, options, canvas, all } = await withCode();
    const change = {
      options: { isValidConnection: code("({ target }) => target === 'b' // only b") },
      minimap: {
        nodeColor: code("({ id }) => id === 'a' ? 'red' : 'blue'"),
        nodeClass: code("({ id }) => 'is-' + id"),
      },
    };
    await set(change);
    const isValid = options.get('isValidConnection')();
    expect([isValid?.(connection), isValid?.({ ...connection, target: 'a' })]).toEqual([true, false]);
    expect(all('.angular-flow__minimap-node.is-a')).toHaveLength(1);
    expect(canvas.settings()).toEqual(change);
    expect(await get()).toMatchObject({ options: change.options });
    await set({ reset: ['all'] });
    expect(options.get('isValidConnection')()).toBeUndefined();
    expect(canvas.change(change).changed).toEqual(['isValidConnection', 'minimap']);
  });

  it('are refused with the reason when they are none, and nothing changes', async () => {
    const { call, canvas } = await withCode();
    const wrong = { options: { isValidConnection: code('({') }, minimap: { nodeColor: code("'red'") } };
    const [first = '', second] = messagesOf(await call('flow_setSettings', wrong));
    expect(first).toContain('/options/isValidConnection/code is no JavaScript that can run here: SyntaxError');
    expect(second).toBe('/minimap/nodeColor/code must be a function');
    expect(canvas.settings()).toEqual({});
  });

  it('are asked about first, with the code', async () => {
    const confirm = vi.fn<(call: FlowToolCall) => boolean>(() => false);
    const { call, canvas } = await withCode({ confirm });
    for (const input of [
      { options: { beforeDelete: code('() => false') } },
      { minimap: { nodeColor: code("() => 'red'") } },
    ]) {
      expect((await call('flow_setSettings', input)).ok).toBe(false);
      expect(confirm.mock.lastCall?.[0].input).toEqual(input);
    }
    expect(canvas.settings()).toEqual({});
  });

  it('stand beside the functions of the application', async () => {
    const run = () => true;
    const { set, option } = await withCode({ functions: { isValidConnection: { all: { description: 'All.', run } } } });
    await set({ options: { isValidConnection: 'all' } });
    expect(option('isValidConnection')).toBe(run);
    await set({ options: { isValidConnection: code('() => false') } });
    expect(option('isValidConnection')).not.toBe(run);
  });

  it('are not taken without withAgentCode(), also not with full access', async () => {
    const { call, tools } = await openPage(false, { access: 'full' });
    for (const input of [
      { options: { isValidConnection: code('() => true') } },
      { minimap: { nodeColor: code("() => 'red'") } },
    ]) {
      expect((await call('flow_setSettings', input)).ok).toBe(false);
    }
    expect(JSON.stringify(tools.tools())).not.toContain('JavaScript');
  });
});

describe('the application', () => {
  it('saves what was set and restores it', async () => {
    const first = await openPage(false);
    await first.set({
      options: { forceColorMode: 'dark', defaultEdgeOptions: { style: { stroke: null } }, deleteKeyCode: null },
      backgrounds: [{ color: 'teal' }, { id: 'b', variant: 'lines' }],
      minimap: { hidden: true },
    });
    const saved = JSON.parse(JSON.stringify(first.canvas.settings())) as AgentSettings;
    expect(saved).toEqual({
      options: { forceColorMode: 'dark', defaultEdgeOptions: { style: { stroke: null } }, deleteKeyCode: null },
      backgrounds: [{ color: 'teal' }, { id: 'b', variant: 'lines' }],
      minimap: { hidden: true },
    });
    TestBed.resetTestingModule();

    const second = await openPage(false);
    expect(second.canvas.change(saved).skipped).toEqual([]);
    await second.fixture.whenStable();
    expect(second.canvas.settings()).toEqual(saved);
    expect(second.all('wl-background').map(colorOf)).toEqual(['teal', '']);
    expect(second.option('defaultEdgeOptions')).toEqual({ deletable: false, style: { strokeWidth: 3 } });
    expect(second.option('deleteKeyCode')).toBeNull();
  });

  it('cannot restore something else', async () => {
    const { canvas } = await openPage(false);
    const { changed, skipped } = canvas.change({ minimap: { width: 'wide' } } as unknown as AgentSettingsChange);
    expect(changed).toEqual([]);
    expect(skipped).toEqual([{ id: '/minimap/width', reason: 'must be number, not string' }]);
  });

  it('has no such tools without the feature, and is told so', async () => {
    @Component({
      selector: 'app-plain',
      imports: [Inside, Wireloom],
      template: '<wire-loom><app-inside /></wire-loom>',
    })
    class Plain {}
    await expect(render(Plain, [provideWireloom(withAgentTools())])).rejects.toThrow(/withAgentSettings/);
  });

  it('is rendered on the server as it is', async () => {
    const html = await renderOnServer(Page, [provideWireloom(withAgentTools(), withAgentSettings())]);
    expect(html).toContain('<wire-loom');
    expect(html).not.toContain('wl-background');
  });
});

describe('two flows', () => {
  it('have settings of their own', async () => {
    @Component({
      selector: 'app-two',
      imports: [Inside, Wireloom],
      template: '<wire-loom id="one"><app-inside /></wire-loom><wire-loom id="two"><app-inside /></wire-loom>',
    })
    class Two {}
    const { host, fixture } = await render(Two, [provideWireloom(withAgentTools(), withAgentSettings())]);
    const [, inside] = fixture.debugElement.queryAll((each) => each.name === 'app-inside');
    await (inside?.componentInstance as Inside).tools.call('flow_setSettings', {
      options: { forceColorMode: 'dark' },
      backgrounds: [{}],
    });
    await fixture.whenStable();
    const [one, two] = [...host.querySelectorAll('wire-loom')];
    expect([one, two].map((flow) => flow?.classList.contains('dark'))).toEqual([false, true]);
    expect([one, two].map((flow) => flow?.querySelectorAll('wl-background').length)).toEqual([0, 1]);
  });
});
