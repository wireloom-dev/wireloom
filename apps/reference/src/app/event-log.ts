import { Directive, DestroyRef, inject } from '@angular/core';
import {
  FlowEvents,
  injectFlow,
  type Connection,
  type EdgeEvent,
  type FlowEventMap,
  type FlowEventName,
  type FlowOutputName,
  type NodeEvent,
} from '@wireloom/core';
import { details } from '../shared/details';
import { instance, recorder } from './session';

type Describe<Name extends FlowOutputName> = (payload: FlowEventMap[Name]) => Readonly<Record<string, unknown>>;

const ofNode = ({ node }: NodeEvent) => details.element(node);
const ofEdge = ({ edge }: EdgeEvent) => details.element(edge);
const drag = ({ node, nodes }: FlowEventMap['nodeDrag']) => details.drag(node, nodes);
const selectionDrag = ({ nodes }: FlowEventMap['selectionDrag']) => details.drag(null, nodes);
const move = ({ event, viewport }: FlowEventMap['move']) => details.move(event, viewport);

/**
 * How each output is written down, by the names `react/main.tsx` uses. The two changesets go another way, and `init`,
 * `nodesInitialized` and `selectionClick` have no counterpart that somebody causes.
 */
const outputs: {
  [
    Name in Exclude<FlowOutputName, 'nodeChanges' | 'edgeChanges' | 'init' | 'nodesInitialized' | 'selectionClick'>
  ]: Describe<Name>;
} = {
  flowError: ({ code }) => ({ code }),
  move,
  moveStart: move,
  moveEnd: move,
  paneScroll: details.none,
  paneClick: details.none,
  paneContextMenu: details.none,
  paneMouseEnter: details.none,
  paneMouseMove: details.none,
  paneMouseLeave: details.none,
  nodeClick: ofNode,
  nodeDoubleClick: ofNode,
  nodeContextMenu: ofNode,
  nodeMouseEnter: ofNode,
  nodeMouseMove: ofNode,
  nodeMouseLeave: ofNode,
  nodeDragStart: drag,
  nodeDrag: drag,
  nodeDragStop: drag,
  selectionDragStart: selectionDrag,
  selectionDrag,
  selectionDragStop: selectionDrag,
  edgeClick: ofEdge,
  edgeDoubleClick: ofEdge,
  edgeContextMenu: ofEdge,
  edgeMouseEnter: ofEdge,
  edgeMouseMove: ofEdge,
  edgeMouseLeave: ofEdge,
  connect: (connection: Connection) => details.connection(connection),
  connectStart: details.connectStart,
  connectEnd: ({ connectionState }) => details.connectEnd(connectionState),
  clickConnectStart: details.connectStart,
  clickConnectEnd: ({ connectionState }) => details.connectEnd(connectionState),
  reconnect: ({ oldEdge, newConnection }) => ({ edge: oldEdge.id, ...details.connection(newConnection) }),
  reconnectStart: ({ edge, handleType }) => details.reconnectStart(edge, handleType),
  reconnectEnd: ({ edge, handleType, connectionState }) => ({
    ...details.reconnectStart(edge, handleType),
    ...details.connectEnd(connectionState),
  }),
  selectionChange: ({ nodes, edges }) => details.elements(nodes, edges),
  selectionStart: details.none,
  selectionEnd: details.none,
  selectionContextMenu: ({ nodes }) => details.elements(nodes, []),
  nodesDelete: (nodes) => details.elements(nodes, []),
  edgesDelete: (edges) => details.elements([], edges),
  delete: ({ nodes, edges }) => details.elements(nodes, edges),
};

/** Gives the page the flow around it, and writes down what its outputs emit. The hub feeds the outputs, so it hears the same. */
@Directive({ selector: '[appEventLog]' })
export class EventLog {
  constructor() {
    instance.set(injectFlow());
    const events = inject(FlowEvents);
    const destroyRef = inject(DestroyRef);
    const on = <Name extends FlowEventName>(name: Name, handler: (payload: FlowEventMap[Name]) => void) => {
      destroyRef.onDestroy(events.on(name, handler));
    };
    for (const [name, describe] of Object.entries(outputs)) {
      on(name as FlowOutputName, (payload) => {
        recorder.log(name, (describe as (payload: unknown) => Readonly<Record<string, unknown>>)(payload));
      });
    }
    on('nodeChanges', (changes) => {
      recorder.logChanges('node', changes);
    });
    on('edgeChanges', (changes) => {
      recorder.logChanges('edge', changes);
    });
  }
}
