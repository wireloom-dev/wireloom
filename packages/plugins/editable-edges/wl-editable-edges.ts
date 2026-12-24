import {
  DestroyRef,
  Directive,
  Injector,
  ViewContainerRef,
  booleanAttribute,
  inject,
  input,
  inputBinding,
  type Provider,
} from '@angular/core';
import type { Edge, JsonSchema, XYPosition } from '@wireloom/kernel';
import {
  injectFlowRuntime,
  provideFlowKeys,
  provideWireloom,
  withEdgePaths,
  type KeyBinding,
  type KeySample,
} from '@wireloom/primitives';
import { registerEdgePointGesture } from './edge-point-gesture';
import { EdgePointControls } from './edge-point-controls';
import { EdgePoints } from './edge-points';
import { createEndsFollower } from './follow-ends';
import type { EdgePointLabels } from './labels';
import { editableEdgePaths } from './paths';
import { slotOf } from './slots';

/** A new control point. */
export interface AddEdgePoint {
  /** The id of the edge. */
  edge: string;
  /** Its place among the others, from 0. Without it the one that fits to `position`, or the widest gap. */
  index?: number;
  /** Where it goes, in flow coordinates. Without it the middle of the line at that place. */
  position?: XYPosition;
}

/** A control point of an edge. */
export interface EdgePointRef {
  /** The id of the edge. */
  edge: string;
  /** The place of the control point, from 0 at the source. */
  index: number;
}

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** Adds a control point to an edge. Its index, `null` when it could not be added. */
    'edgePoint.add': { input: AddEdgePoint; result: number | null };
    /** Moves a control point. `true` when there is one. */
    'edgePoint.move': { input: EdgePointRef & { position: XYPosition }; result: boolean };
    /** Removes a control point. `true` when there was one. */
    'edgePoint.remove': { input: EdgePointRef; result: boolean };
    /** Selects an edge and takes the focus to its first control point. `false` when it cannot be edited. */
    'edgePoint.focus': { input: { edge: string }; result: boolean };
  }
}

const edge: JsonSchema = {
  type: 'string',
  description: 'The id of the edge. Its type has to be one with control points.',
};
const index: JsonSchema = { type: 'integer', minimum: 0, description: 'The place of the control point, from 0.' };
const position: JsonSchema = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
  additionalProperties: false,
  description: 'Where the control point goes, in flow coordinates.',
};
const inputOf = (properties: Readonly<Record<string, JsonSchema>>, required: string[]): JsonSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const onControl = ({ target }: KeySample): boolean => slotOf(target?.part) !== null;
const onPoint = ({ target }: KeySample): boolean => slotOf(target?.part)?.kind === 'point';

/** The keymap leaves the keys of a button to the browser, which would scroll the page, or go back in some. */
const keep = (sample: KeySample): void => {
  sample.preventDefault();
};

/** What only a key press sends, in place of a position. */
interface Step {
  readonly step: string;
  readonly far: boolean;
}

const keys: Provider[] = provideFlowKeys([
  {
    keyCode: arrows.flatMap((key) => [key, `Shift+${key}`]),
    command: 'edgePoint.move',
    when: onPoint,
    inputFor: (sample): Step & object => {
      const { key, modifiers, target } = sample;
      keep(sample);
      return { ...slotOf(target?.part), step: key, far: modifiers.shift };
    },
  },
  {
    keyCode: 'F2',
    command: 'edgePoint.focus',
    when: ({ target }) => target?.part.kind === 'edge',
    inputFor: ({ target }) => ({ edge: target?.owner?.id }),
  },
]);

/**
 * Bound while the flow runs, because the key that deletes what is selected comes before a provided one. It holds on
 * every control, or the next press would delete the edge once its last point is gone. One press removes one point.
 */
const removeKeys: KeyBinding = {
  keyCode: ['Delete', 'Backspace'],
  command: 'edgePoint.remove',
  when: onControl,
  inputFor: (sample) => {
    keep(sample);
    return { ...slotOf(sample.target?.part), ...((sample.repeat || !onPoint(sample)) && { index: -1 }) };
  },
};

/**
 * Edges with control points the user can add, move and remove, for the flow it is on. It brings the edge types
 * `editable-linear`, `editable-catmull-rom` and `editable-bezier`. The points are `pathOptions.points` of the edge, so
 * they are saved with it, and they move along when its nodes move.
 *
 * The controls are there while one such edge is the only one that is selected. The commands `edgePoint.add`,
 * `edgePoint.move` and `edgePoint.remove` do the same for a button, a menu or an agent.
 *
 * Inside `<wl-flow-provider>`, put it on the provider: on the flow it is too late for the edge types and the keys.
 *
 * @example
 * ```html
 * <wire-loom wlEditableEdges [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlEditableEdges], [wlFlow][wlEditableEdges], wl-flow-provider[wlEditableEdges]',
  providers: [provideWireloom(withEdgePaths(editableEdgePaths)), keys],
})
export class WlEditableEdges {
  /**
   * Whether the control points can be edited. The edges are drawn through them and keep them when a node moves in any
   * case.
   *
   * @default true
   */
  readonly wlEditableEdges = input(true, { transform: booleanAttribute });

  /**
   * The edge types with control points. Name yours here when you have registered a path function of your own that draws
   * `points`, or a component for such a type.
   *
   * @default the three types of this plugin
   */
  readonly editableEdgeTypes = input<readonly string[]>(Object.keys(editableEdgePaths));

  /** Whether the control points of an edge may be edited, asked for each edge. Without it all may. */
  readonly canEditEdge = input<(edge: Edge) => boolean>();

  /** The texts of the controls, for assistive technology. What is missing is English. */
  readonly edgePointLabels = input<Partial<EdgePointLabels>>({});

  constructor() {
    const runtime = injectFlowRuntime();
    const { announcer, commands, keymap, transactions } = runtime;
    const points = new EdgePoints({
      enabled: this.wlEditableEdges,
      types: this.editableEdgeTypes,
      canEdit: this.canEditEdge,
      labels: this.edgePointLabels,
    });
    const follow = createEndsFollower(runtime, points.isShaped);
    registerEdgePointGesture(points);

    const ends = [
      keymap.bind(removeKeys),
      transactions.intercept((changes, next, meta) => {
        next(follow(changes, meta));
      }),
      commands.register({
        id: 'edgePoint.add',
        title: 'Add a control point',
        tool: {
          description:
            'Adds a control point to an edge, so that its line goes through there. Returns its index, or null when the edge may not be edited.',
          inputSchema: inputOf({ edge, index, position }, ['edge']),
          outputSchema: { type: ['integer', 'null'] },
        },
        execute: (input) => {
          const { edge: id, index: at, position: to } = input as AddEdgePoint;
          return points.add(id, at, to);
        },
      }),
      commands.register({
        id: 'edgePoint.move',
        title: 'Move a control point',
        tool: {
          description:
            'Moves a control point of an edge, one of its pathOptions.points. Returns false when there is no such point or the edge may not be edited.',
          inputSchema: inputOf({ edge, index, position }, ['edge', 'index', 'position']),
          outputSchema: { type: 'boolean' },
        },
        execute: (input) => {
          const { edge: id, index: at, position: to } = input as EdgePointRef & { position?: XYPosition };
          if (to) return points.move(id, at, to);
          const { step, far } = input as Step;
          const stepped = points.step({ edge: id, kind: 'point', index: at }, step, far);
          // The label the arrow keys give the moves of nodes, so that a history joins the ones of a key that is held.
          const isMoved = stepped !== null && points.move(id, at, stepped, 'move');
          if (isMoved) announcer.announce(points.labels().moved(at + 1, stepped));
          return isMoved;
        },
      }),
      commands.register({
        id: 'edgePoint.remove',
        title: 'Remove a control point',
        tool: {
          description:
            'Removes a control point of an edge. The points after it get the index before theirs. Returns false when there is no such point or the edge may not be edited.',
          inputSchema: inputOf({ edge, index }, ['edge', 'index']),
          outputSchema: { type: 'boolean' },
        },
        execute: (input) => {
          const { edge: id, index: at } = input as EdgePointRef;
          return points.remove(id, at);
        },
      }),
      // Without a tool: where the focus is, is the business of the person at the keyboard.
      commands.register({
        id: 'edgePoint.focus',
        title: 'Edit the control points',
        execute: (input) => points.focus((input as { edge: string }).edge),
      }),
    ];
    // A directive has no template, so it makes a component, which finds the flow through its injector.
    inject(ViewContainerRef).createComponent(EdgePointControls, {
      injector: inject(Injector),
      bindings: [inputBinding('points', () => points)],
    });
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
    });
  }
}
