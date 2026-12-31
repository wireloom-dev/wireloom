import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  afterNextRender,
  afterRenderEffect,
  createComponent,
  inject,
  type Provider,
  type WritableSignal,
} from '@angular/core';
import {
  EdgeLayer,
  EdgesState,
  injectFlowRuntime,
  provideEdgeLayer,
  provideFlowBehavior,
  provideFlowCommand,
  provideFlowKeys,
  type EdgeRendererName,
  type KeySample,
} from '@wireloom/primitives';
import { CanvasEdgeLayer } from './canvas-edge-layer';
import type { CanvasEdgeLayerOptions } from './canvas-edge-layer-options';
import { CanvasEdgeParts, EDGE_CURSOR } from './canvas-edge-parts';
import { CanvasFlow } from './canvas-flow';
import { EdgeCursor, isTabStop, tabStop, type CursorStep } from './edge-cursor';
import { EdgePress } from './edge-press';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /**
     * Moves the keyboard to another edge on the canvas, seen from the edge `from` or from the tab stop. `true` when
     * there is one.
     */
    'canvas-edges.focus': { input: { to: 'next' | 'previous' | 'first' | 'last'; from?: string }; result: boolean };
  }
}

/** The canvas of the flow the caller is in. */
function injectCanvasFlow(): CanvasFlow | undefined {
  const layer = inject(EdgeLayer);
  return layer instanceof CanvasEdgeLayer ? layer.flowOf(inject(EdgesState)) : undefined;
}

/** Connects a flow to the layer. It runs for every flow, also for one with another layer. */
function startCanvas(): void {
  const layer = inject(EdgeLayer);
  const { edges, elements, input, keymap, portals } = injectFlowRuntime();
  // Provided twice, once for the application and once for a component, it runs twice.
  if (!(layer instanceof CanvasEdgeLayer) || layer.flowOf(edges)) return;
  const destroyRef = inject(DestroyRef);
  const injector = inject(Injector);
  const environmentInjector = inject(EnvironmentInjector);
  const flow = new CanvasFlow(layer.options, layer.renderers);
  const cursor = new EdgeCursor(flow);
  flow.cursor = cursor;
  destroyRef.onDestroy(layer.connect(edges, flow));
  destroyRef.onDestroy(cursor.listen());
  destroyRef.onDestroy(input.addGesture(new EdgePress(cursor, keymap)));
  // Never on the server, and not before the hydration is done.
  afterNextRender(() => {
    const elementInjector = Injector.create({
      parent: injector,
      providers: [{ provide: EDGE_CURSOR, useValue: cursor }],
    });
    const parts = createComponent(CanvasEdgeParts, { environmentInjector, elementInjector });
    const remove = portals.add('viewport-back', { template: parts.instance.template(), injector: elementInjector });
    // The component has no place in the page and so no effects.
    afterRenderEffect(
      (onCleanup) => {
        cursor.stop = parts.instance.stop()?.nativeElement;
        if (cursor.stop) onCleanup(elements.register(cursor.stop, tabStop));
      },
      { injector },
    );
    destroyRef.onDestroy(() => {
      remove();
      parts.destroy();
    });
  });
}

const steps: Readonly<Record<string, CursorStep>> = {
  ArrowRight: 'next',
  ArrowDown: 'next',
  ArrowLeft: 'previous',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

/** At the tab stop, or on an edge. An edge in SVG counts as well: a selected one may be there. */
const onEdges = ({ target }: KeySample): boolean =>
  target !== null && (isTabStop(target) || target.owner?.kind === 'edge');

/**
 * Draws the edges on a canvas instead of in SVG. It is faster where many edges change at once, and with
 * `levelOfDetail` where thousands of nodes are in view; measure your flow. No template changes. An edge the canvas
 * cannot draw exactly as the page does stays in SVG, for example one with a component, a class or a marker of the
 * application.
 *
 * @param options - the size of labels, the level of detail and texts
 *
 * @example
 * ```ts
 * bootstrapApplication(App, { providers: [provideCanvasEdgeLayer()] });
 * ```
 */
export function provideCanvasEdgeLayer(options: CanvasEdgeLayerOptions = {}): Provider[] {
  return provideDrawnEdges(() => new CanvasEdgeLayer(options));
}

/**
 * What draws the edges of the flow the caller is inside: `svg`, `canvas`, or `webgl` with `provideWebglEdgeLayer()`.
 * Write to it to change it while the flow runs. A name that is not provided draws as the canvas does.
 *
 * @throws when there is no flow around the caller, or no renderer from this package
 *
 * @example
 * ```ts
 * const renderer = injectEdgeRenderer();
 * renderer.set('svg');
 * ```
 */
export function injectEdgeRenderer(): WritableSignal<EdgeRendererName> {
  const choice = inject(EdgeLayer).choiceOf?.(inject(EdgesState));
  if (!choice) throw new Error('Wireloom: there is no edge renderer to choose here. Add provideCanvasEdgeLayer().');
  return choice.current;
}

/**
 * Everything around a layer that is a canvas or has one: the pointer and the keyboard.
 *
 * @param create - makes the layer
 */
export function provideDrawnEdges(create: () => CanvasEdgeLayer): Provider[] {
  return [
    provideEdgeLayer(create),
    provideFlowBehavior(startCanvas),
    // Without `tool`: where the keyboard of a person is, is not the business of an agent.
    provideFlowCommand<{ to: CursorStep; from?: string }, boolean>({
      id: 'canvas-edges.focus',
      title: 'Go to an edge',
      canExecute: () => (injectCanvasFlow()?.cursor?.count() ?? 0) > 0,
      execute: ({ to, from }) => injectCanvasFlow()?.cursor?.move(to, from) ?? false,
    }),
    provideFlowKeys([
      {
        keyCode: Object.keys(steps),
        command: 'canvas-edges.focus',
        when: onEdges,
        inputFor: ({ key, target }) => ({
          to: steps[key],
          ...(target?.owner ? { from: target.owner.id } : {}),
        }),
      },
    ]),
  ];
}
