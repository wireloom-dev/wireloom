import type { PageNode } from '../../apps/reference/src/shared/pages';
import type { Frame } from '../../apps/reference/src/shared/probe';
import type { FlowSettings } from '../../apps/reference/src/shared/settings';
import { TOLERANCE, type Difference } from './compare';
import type { Input } from './scenario';

/** What is known about where the two libraries differ. */
export interface Known {
  readonly id: string;
  /**
   * - `deviation`: deliberate, and recorded in a decision.
   * - `difference`: a fault, filed to be repaired. The entry goes with the repair.
   */
  readonly kind: 'deviation' | 'difference';
  /** Where it is recorded: a file of the repository, with a point in it. */
  readonly source: string;
  /** What each side does. */
  readonly what: string;
  /** The two flows are not in the same state from here on, so nothing after this frame can be compared. */
  readonly diverges?: boolean;
  /** Whether this is why the values differ. As narrow as it can be: what it covers nobody looks at again. */
  explains(difference: Difference, at: Moment): boolean;
}

/** What was going on when a value differed. */
export interface Moment {
  readonly options: FlowSettings;
  readonly nodes: readonly PageNode[];
  readonly page: string;
  /** What led to the frame; `undefined` for the start. */
  readonly input: Input | undefined;
  /** What came before it. */
  readonly earlier: readonly Input[];
  /** A button or a finger is down, or has just gone up. */
  readonly pressed: boolean;
  /** The keys that are down. */
  readonly held: ReadonlySet<string>;
  /** Those that were down at the last press. */
  readonly pressedWith: ReadonlySet<string>;
  /** Something was drawn elsewhere since the pointer moved the last time, so it can be over something else now. */
  readonly shifted: boolean;
  readonly react: Frame;
  readonly ours: Frame;
  /** The React frame before. */
  readonly before: Frame | undefined;
}

const decisions = 'docs/adr/proposed/WP-304-conformance-deviations.md';
const table = 'docs/architecture/public-api.md, deviations from upstream';

const hover = /^events\.(node|edge|pane)Mouse(Enter|Move|Leave)(\.id)?$/;
const selecting =
  /^(nodes\.[^.]+\.selected|edges\.[^.]+\.selected|drawn\.nodes\.[^.]+\.z|drawn\.selectionBox.*|events\.selectionChange.*|changes\.(node|edge)\.select)$/;

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const field = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[name] : undefined;
const byProgram = (event: unknown): boolean => field(event, 'byUser') === false;
const has = ({ events }: Frame, name: string): boolean => events.some((event) => event.name === name);
const selectedIn = ({ nodes, edges }: Frame): number => [...nodes, ...edges].filter(({ selected }) => selected).length;
/** The names of the events without some of them. */
const without = (names: RegExp, order: unknown): string =>
  String(order)
    .split(' ')
    .filter((name) => !names.test(name))
    .join(' ');
const TIMED = /paneMouse|moveEnd/;
const isMinimapMove = (path: string): boolean => /^events\.move(Start|End)?(\.byUser)?$/.test(path);
const isDragging = ({ nodes }: Frame): boolean => nodes.some(({ dragging }) => dragging);
/** Whether something is under way that pans when it comes near the border. */
const isAtTheBorder = (frame: Frame): boolean =>
  isDragging(frame) || frame.drawn.marquee !== null || frame.drawn.connectionLine !== null;
/** How many steps the program moved the viewport by. */
const panStepsIn = ({ events }: Frame): number =>
  events.filter(({ name, detail }) => name === 'move' && byProgram(detail)).length;

/** Every entry, the narrower ones first: the first that explains a difference is the one that is reported. */
export const known: readonly Known[] = [
  {
    id: 'box-drag-after-marquee',
    kind: 'difference',
    source: 'plan/icr/WP-304-native-drag.md',
    what:
      'After a marquee drawn with Shift the browser takes a press on the box around the selected nodes for a drag of ' +
      'its own and cancels the pointer. React Flow prevents that (d3-drag), ours does not and drops the drag.',
    diverges: true,
    explains: (_, { pressed, react, ours, before }) =>
      pressed && Boolean(before?.drawn.selectionBox) && isDragging(react) && !isDragging(ours),
  },
  {
    id: 'selection-order',
    kind: 'difference',
    source: 'plan/icr/WP-304-selection-order.md',
    what: 'React Flow tells the selected elements in the order of the array, ours in the order they were selected in.',
    explains: ({ path, react, ours }) =>
      /^events\.selection\w+\.(nodes|edges)$/.test(path) &&
      String(react).split(' ').sort().join() === String(ours).split(' ').sort().join(),
  },
  {
    id: 'deselecting-keeps-the-focus',
    kind: 'difference',
    source: 'plan/icr/WP-304-blur-on-deselect.md',
    what:
      'A click or a drag with the multi-selection key that deselects a node or an edge takes the focus from it in ' +
      'React Flow. Here only the keyboard does that.',
    diverges: true,
    explains: ({ path, react, ours }, { pressed, pressedWith, ours: { nodes, edges } }) =>
      path === 'drawn.focus' &&
      react === null &&
      pressed &&
      pressedWith.has('Control') &&
      [...nodes, ...edges].some(({ id, selected }) => id === ours && !selected),
  },
  {
    id: 'click-after-a-drag-that-moved-nothing',
    kind: 'difference',
    source: 'plan/icr/WP-304-click-after-still-drag.md',
    what:
      'A drag that leaves every node where it was, for example within one step of the grid, ends with a click in React ' +
      'Flow. Here it is no click.',
    // The click can take the selection away, with the multi-selection key.
    diverges: true,
    explains: ({ path }, { input, react, ours }) =>
      input?.type === 'up' &&
      has(react, 'nodeClick') &&
      !has(ours, 'nodeClick') &&
      has(react, 'nodeDragStop') &&
      has(ours, 'nodeDragStop') &&
      (path === 'events.nodeClick' || path === 'drawn.focus' || selecting.test(path)),
  },
  {
    id: 'press-on-a-node-that-ends-beside-it',
    kind: 'difference',
    source: 'plan/icr/WP-304-press-that-leaves-its-node.md',
    what:
      'A press on a node that comes up beside it, before it was a drag, is no click in React Flow. Here it is a click ' +
      'on the pane, which clears the selection.',
    diverges: true,
    explains: ({ path }, { input, react, ours }) =>
      input?.type === 'up' &&
      has(ours, 'paneClick') &&
      !has(react, 'paneClick') &&
      (path === 'events.paneClick' || path === 'drawn.focus' || selecting.test(path)),
  },
  {
    id: 'press-during-a-transition',
    kind: 'difference',
    source: 'plan/icr/WP-304-press-ends-transition.md',
    what:
      'A press on the pane ends a transition of the viewport in React Flow. Here the transition goes on until the ' +
      'press has become a drag or has come up.',
    diverges: true,
    explains: ({ path }, { input, react, ours, before }) =>
      input?.type === 'down' &&
      (path.startsWith('drawn.viewport.') || /^events\.move(End)?$/.test(path)) &&
      before?.drawn.viewport.zoom === react.drawn.viewport.zoom &&
      react.drawn.viewport.zoom !== ours.drawn.viewport.zoom,
  },
  {
    id: 'the-menu-of-a-node-is-not-the-one-of-the-pane',
    kind: 'deviation',
    source: `${decisions}, 20`,
    what:
      'The right button on a node that cannot be dragged opens the menu of the node. With panOnDrag for that button ' +
      'React Flow opens the one of the pane too.',
    explains: ({ path, ours }, { react, ours: frame }) =>
      path === 'events.paneContextMenu' &&
      listOf(ours).length === 0 &&
      has(react, 'nodeContextMenu') &&
      has(frame, 'nodeContextMenu'),
  },
  {
    id: 'double-click-that-zooms-is-told',
    kind: 'deviation',
    source: `${decisions}, 22`,
    what:
      'A double click on a node that cannot be dragged zooms, and nodeDoubleClick is told. In React Flow d3-zoom stops ' +
      'the event before React hears of it.',
    explains: ({ path, react, ours }, frame) =>
      path === 'events.nodeDoubleClick' &&
      listOf(react).length === 0 &&
      listOf(ours).length === 1 &&
      has(frame.react, 'moveStart') &&
      has(frame.ours, 'moveStart'),
  },
  {
    id: 'context-menu-while-the-pan-key-is-held',
    kind: 'difference',
    source: 'plan/icr/WP-304-context-menu-with-pan-key.md',
    what:
      'With panOnDrag for the right button and Space held, only the left button pans. The right one opens the menu in ' +
      'React Flow; here the pipeline leaves the menu to a pan that never comes.',
    explains: ({ path, ours }, { options, held }) =>
      path === 'events.paneContextMenu' && listOf(ours).length === 0 && held.has('Space') && options.panOnDrag !== true,
  },
  {
    id: 'click-connect-end-order',
    kind: 'difference',
    source: 'plan/icr/WP-304-click-connect-end.md',
    what: 'A click on the pane that gives up a connection tells clickConnectEnd before paneClick, ours after it.',
    explains: ({ path, react, ours }) =>
      path === 'events.order' &&
      String(react).includes('clickConnectEnd') &&
      without(/paneMouse/, react).replace('clickConnectEnd paneClick', 'paneClick clickConnectEnd') ===
        without(/paneMouse/, ours),
  },
  {
    id: 'auto-pan-beyond-the-extent',
    kind: 'deviation',
    source: `${decisions}, 14`,
    what:
      'A node that its extent holds does not pan the viewport at the pinned commit and here. @xyflow/system 1.0.1, ' +
      'which @xyflow/react 13.0.3 brings, does not have that yet and goes on.',
    diverges: true,
    explains: ({ path }, moment) =>
      /^(drawn\.viewport\.|events\.move|nodes\.|drawn\.)/.test(path) &&
      isDragging(moment.react) &&
      panStepsIn(moment.react) > 0 &&
      moment.react.nodes.some(({ id, dragging }) => dragging && isHeld(id, moment)),
  },
  {
    id: 'second-marquee-over-the-same',
    kind: 'deviation',
    source: table,
    what: 'Every marquee starts from an empty selection. React Flow compares with the marquee before.',
    diverges: true,
    explains: ({ path }, { react, ours, input, earlier, before }) =>
      selecting.test(path) &&
      input?.type === 'move' &&
      earlier.some(({ type }) => type === 'up') &&
      (has(react, 'selectionStart') || before?.drawn.marquee != null) &&
      selectedIn(react) < selectedIn(ours),
  },
  {
    id: 'pan-to-a-child-that-gets-the-focus',
    kind: 'deviation',
    source: table,
    what: 'The viewport moves to where a child is. React Flow takes its position relative to the parent.',
    diverges: true,
    explains: ({ path }, { ours, input, nodes }) =>
      /^(drawn\.viewport\.|events\.move)/.test(path) &&
      (input?.type === 'keydown' || input?.type === 'rest') &&
      nodes.some(({ id, parentId }) => id === ours.drawn.focus && parentId !== undefined),
  },
  {
    id: 'the-flow-writes-the-edges',
    kind: 'deviation',
    source: table,
    what: 'The flow adds a new edge to a bound array and moves its end itself. In React the application does.',
    explains: ({ path, react }, frame) =>
      /^changes\.edge\.(add|remove)$/.test(path) &&
      react === undefined &&
      (has(frame.react, 'connect') || has(frame.react, 'reconnect')),
  },
  {
    id: 'resize-that-changes-nothing',
    kind: 'deviation',
    source: 'docs/adr/0029-press-without-resize.md',
    what: 'A resize that changed nothing writes nothing. React Flow sends a change with the same size.',
    explains: ({ path, react, ours }, { input }) =>
      path === 'changes.node.dimensions' && input?.type === 'up' && String(react).endsWith(' resized') && !ours,
  },
  {
    id: 'resize-at-zero',
    kind: 'deviation',
    source: 'docs/adr/0027-resize-differences.md',
    what:
      'A node with expandParent goes to a coordinate of 0. React Flow takes 0 for no coordinate and leaves the node ' +
      'where it was.',
    diverges: true,
    explains: ({ path }, { page, nodes, ours }) =>
      page === 'resize' &&
      /position|^drawn\.(nodes|edges)\.|^nodes\.|^changes\.node\./.test(path) &&
      nodes.some(
        ({ id, expandParent }) =>
          expandParent && ours.nodes.some((node) => node.id === id && (node.position.x === 0 || node.position.y === 0)),
      ),
  },
  {
    id: 'press-with-the-selection-key-focuses',
    kind: 'deviation',
    source: 'docs/adr/0025-input-rules.md, 3',
    what:
      'A press that may become a marquee gives the focus to the node it is on, like any other: the pipeline does not ' +
      'prevent the default of a press. React Flow does when the marquee begins on a node.',
    diverges: true,
    explains: ({ path, ours }, { pressed, pressedWith }) =>
      path === 'drawn.focus' && ours !== null && pressed && pressedWith.has('Shift'),
  },
  {
    id: 'middle-button-keeps-the-focus',
    kind: 'deviation',
    source: 'docs/adr/0025-input-rules.md, 3',
    what:
      'The default of a press of the middle button is prevented, against the scrolling of the browser, so the focus ' +
      'stays where it is. In React Flow it goes to what was pressed, or away from everything.',
    diverges: true,
    explains: ({ path }, { input, earlier }) => {
      const press = [...earlier, input].flatMap((other) => (other?.type === 'down' ? [other] : [])).at(-1);
      if (press?.button !== 'middle') return false;
      // A button that has the focus is pressed with Space.
      return path === 'drawn.focus' || (input?.type === 'keyup' && input.key === 'Space');
    },
  },
  {
    id: 'a-move-to-the-same-place-is-none',
    kind: 'deviation',
    source: `${decisions}, 5`,
    what: 'A move by the program to where the viewport is tells nothing. React Flow tells move and moveEnd.',
    explains: ({ path, react, ours }, { before }) => {
      const goesOn = (event: unknown): boolean =>
        (['x', 'y', 'zoom'] as const).some((name) => {
          const was = before?.drawn.viewport[name];
          return was === undefined || Math.abs(Number(field(event, name)) - was) > TOLERANCE;
        });
      return (
        /^events\.move(End)?$/.test(path) &&
        listOf(react).length > listOf(ours).length &&
        listOf(react).filter(goesOn).length === listOf(ours).filter(goesOn).length
      );
    },
  },
  {
    id: 'the-first-step-of-an-auto-pan',
    kind: 'deviation',
    source: `${decisions}, 15`,
    what:
      'An auto-pan begins with the next frame. When a gesture begins at the border already, React Flow makes the first ' +
      'step at once, for a node with the place of the press, and so is one step ahead.',
    diverges: true,
    explains: ({ path }, { pressed, react, ours }) =>
      pressed &&
      isAtTheBorder(react) &&
      !ours.events.some(({ name, detail }) => name === 'move' && !byProgram(detail)) &&
      /^(nodes|drawn|events\.(move|moveEnd|order|nodeDrag|selectionDrag|selectionChange)|changes)(\.|$)/.test(path) &&
      panStepsIn(react) === panStepsIn(ours) + 1,
  },
  {
    id: 'a-marquee-is-no-drag-of-the-browser',
    kind: 'deviation',
    source: `${decisions}, 21`,
    what:
      'After one marquee the browser can take the next one for a drag of its own. React Flow loses the pointer then and ' +
      'leaves the marquee where it is, for good. Here it goes on.',
    diverges: true,
    explains: ({ path }, { input, react, before }) =>
      input?.type === 'move' &&
      path.startsWith('drawn.marquee') &&
      Boolean(before?.drawn.marquee) &&
      JSON.stringify(react.drawn.marquee) === JSON.stringify(before?.drawn.marquee) &&
      JSON.stringify(react.drawn.viewport) === JSON.stringify(before?.drawn.viewport),
  },
  {
    id: 'the-marquee-follows-the-viewport',
    kind: 'deviation',
    source: `${decisions}, 19`,
    what:
      'The corner a marquee began at stays where it is on the canvas when the viewport moves by itself meanwhile. React ' +
      'Flow puts it there with the next movement of the pointer.',
    explains: ({ path }, { react, before }) =>
      path.startsWith('drawn.marquee.') &&
      before !== undefined &&
      Object.entries(react.drawn.viewport).some(([name, value]) => field(before.drawn.viewport, name) !== value),
  },
  {
    id: 'a-step-of-an-auto-pan-that-is-cut-short',
    kind: 'deviation',
    source: `${decisions}, 16`,
    what:
      'A dragged node stays under the pointer when translateExtent cuts a step of the auto-pan short. React Flow moves ' +
      'the node by the whole step.',
    diverges: true,
    explains: ({ path }, { pressed, react, ours, options }) =>
      pressed &&
      options.translateExtent !== undefined &&
      isDragging(react) &&
      panStepsIn(react) > 0 &&
      panStepsIn(ours) > 0 &&
      /^(nodes\.|drawn\.(nodes|edges|selectionBox)|events\.(nodeDrag|selectionDrag)|changes\.node\.position)/.test(
        path,
      ),
  },
  {
    id: 'array-follows-once-per-frame',
    kind: 'deviation',
    source: 'docs/adr/0021-entity-store-rules.md, write-back',
    what:
      'While a gesture runs the bound array is written once per frame, so during an auto-pan it is one step behind the ' +
      'events and the screen. React Flow writes it with every event.',
    explains: ({ path }, { react, ours, pressed }) => {
      const id = /^nodes\.([^.]+)\.(position\.[xy]|width|height)$/.exec(path)?.[1];
      return pressed && id !== undefined && has(ours, 'move') && isDrawnTheSame(id, react, ours);
    },
  },
  {
    id: 'measured-while-it-is-resized',
    kind: 'deviation',
    source: `${decisions}, 17`,
    what:
      'While a node is resized the bound array has the size it was given. React Flow measures the element meanwhile and ' +
      'writes the whole pixels it finds.',
    explains: ({ path, react, ours }, { pressed, page }) =>
      page === 'resize' &&
      pressed &&
      /^nodes\.[^.]+\.(width|height)$/.test(path) &&
      Number.isInteger(react) &&
      Math.abs(Number(react) - Number(ours)) <= 0.5,
  },
  {
    id: 'no-hover-for-fingers',
    kind: 'deviation',
    source: `${decisions}, 9`,
    what: 'A finger does not hover: the pane tells of the pointer over it for a mouse and a pen only.',
    explains: ({ path, ours }, { input }) =>
      path.startsWith('events.paneMouse') && input?.type === 'touch' && listOf(ours).length === 0,
  },
  {
    id: 'no-hover-during-a-gesture',
    kind: 'deviation',
    source: 'docs/adr/0025-input-rules.md, 1',
    what:
      'A gesture captures its pointer, so nothing below it hears that the pointer passes. React Flow goes on telling, ' +
      'also about the dragged node, which comes a frame later than the pointer.',
    explains: ({ path, react, ours }, { pressed }) =>
      pressed && hover.test(path) && listOf(ours).length < listOf(react).length,
  },
  {
    id: 'hover-until-the-threshold',
    kind: 'deviation',
    source: `${decisions}, 8`,
    what:
      'A pressed pointer hovers until its movement is a gesture. In React Flow d3-drag keeps the mouse events from the ' +
      'nodes from the press on.',
    explains: ({ path, react, ours }, { pressed }) =>
      pressed && hover.test(path) && listOf(ours).length > listOf(react).length,
  },
  {
    id: 'hover-follows-the-pointer',
    kind: 'deviation',
    source: `${decisions}, 8`,
    what:
      'The pointer enters and leaves with its own movement. For the mouse events React Flow uses, Chromium also makes ' +
      'some up a moment after something moved below a pointer that rests. After a gesture ours catches up with the next ' +
      'movement.',
    explains: ({ path }, { shifted }) => hover.test(path) && shifted,
  },
  {
    id: 'hover-from-the-inside-out',
    kind: 'deviation',
    source: `${decisions}, 8`,
    what:
      'One listener tells of a movement from the innermost element outwards. In React Flow the pane listens to pointer ' +
      'events and comes before the nodes and edges, which listen to mouse events.',
    explains: ({ path, react, ours }) =>
      path === 'events.order' && without(/paneMouse/, react) === without(/paneMouse/, ours),
  },
  {
    id: 'drag-without-threshold-starts-with-the-movement',
    kind: 'deviation',
    source: `${decisions}, 1`,
    what:
      'With nodeDragThreshold 0 a drag is told, and the node selected, with the first movement or with the release. ' +
      'React Flow does it at the press, which takes the click from the buttons in a node.',
    explains: ({ path }, { options, pressed }) =>
      options.nodeDragThreshold === 0 &&
      pressed &&
      (selecting.test(path) || /^events\.(nodeDragStart|order)/.test(path)),
  },
  {
    id: 'resize-starts-with-the-movement',
    kind: 'deviation',
    source: `${decisions}, 2`,
    what: 'resizeStart comes with the first movement or with the release. In React Flow it comes with the press.',
    explains: ({ path, react, ours }, { pressed }) =>
      path === 'events.resizeStart' && pressed && listOf(react).length + listOf(ours).length === 1,
  },
  {
    id: 'a-gesture-is-no-click',
    kind: 'deviation',
    source: `${decisions}, 3`,
    what:
      'A connection that ends over the node, the edge or the handle it began at clicks it in React Flow, which selects ' +
      'it or begins a connection by click. Here a press that became a gesture is never a click.',
    diverges: true,
    explains: ({ path }, { react, ours, input }) =>
      input?.type === 'up' &&
      (has(react, 'connectEnd') || has(react, 'reconnectEnd')) &&
      ['nodeClick', 'edgeClick', 'clickConnectStart'].some(
        (name) => has(react, name) && !has(ours, name) && (path === `events.${name}` || selecting.test(path)),
      ),
  },
  {
    id: 'selection-change-after-the-event',
    kind: 'deviation',
    source: `${decisions}, 18`,
    what:
      'The change of the selection is told once the browser is through with an event. React Flow tells it between the ' +
      'second click and the double click, which are two events of one release.',
    explains: ({ path, react, ours }) =>
      path === 'events.order' &&
      String(react).includes('nodeClick selectionChange nodeDoubleClick') &&
      without(/paneMouse|selectionChange/, react) === without(/paneMouse|selectionChange/, ours),
  },
  {
    id: 'moves-by-the-program-start-too',
    kind: 'deviation',
    source: `${decisions}, 4`,
    what: 'A move of the viewport by the program tells moveStart too. React Flow tells only move and moveEnd.',
    explains: ({ path, react, ours }, { page }) =>
      page !== 'minimap' &&
      path === 'events.moveStart' &&
      listOf(react).every((event) => !byProgram(event)) &&
      listOf(ours).length > listOf(react).length &&
      listOf(ours).filter((event) => !byProgram(event)).length === listOf(react).length,
  },
  {
    id: 'the-minimap-is-moved-by-the-user',
    kind: 'deviation',
    source: `${decisions}, 6`,
    what:
      'A drag on the minimap is one movement by the user, with one start and one end. React Flow tells of every step as ' +
      'a move by the program.',
    explains: ({ path }, { page }) => page === 'minimap' && isMinimapMove(path),
  },
  {
    id: 'the-end-of-a-pan-does-not-wait',
    kind: 'deviation',
    source: `${decisions}, 7`,
    what:
      'React Flow tells moveEnd from a timer: after everything else, and with panOnScroll, which the key for the pan ' +
      'switches on too, 150 ms later. It also starts a movement of its own for every turn of a pinch on a touchpad ' +
      'then. Here a movement ends with its last step, and the turns are one movement.',
    explains: ({ path, react, ours }, { options, input, held, earlier }) => {
      if (path === 'events.order') return without(TIMED, react) === without(TIMED, ours);
      const space = held.has('Space') || earlier.some((other) => other.type === 'keydown' && other.key === 'Space');
      if (!options.panOnScroll && !space) return false;
      return path === 'events.moveEnd'
        ? listOf(react).length !== listOf(ours).length
        : path === 'events.moveStart' && input?.type === 'wheel' && input.pinch && listOf(ours).length === 0;
    },
  },
  {
    id: 'every-finger-moves-by-itself',
    kind: 'deviation',
    source: `${decisions}, 10`,
    what:
      'Pointer events tell of one finger after the other, so a movement of two fingers is two steps that end at the ' +
      'same viewport. React Flow gets one touch event for both.',
    explains: ({ path, react, ours }, { input }) =>
      path === 'events.move' &&
      input?.type === 'touch' &&
      listOf(react).length < listOf(ours).length &&
      JSON.stringify(listOf(react).at(-1)) === JSON.stringify(listOf(ours).at(-1)),
  },
  {
    id: 'escape-without-a-selection',
    kind: 'deviation',
    source: `${decisions}, 11`,
    what: 'Escape on a node or an edge that is not selected does nothing. React Flow selects the node and blurs the edge.',
    diverges: true,
    explains: ({ path }, { input, before }) =>
      input?.type === 'keydown' &&
      input.key === 'Escape' &&
      (path === 'drawn.focus' || path === 'events.order' || selecting.test(path)) &&
      ![...(before?.nodes ?? []), ...(before?.edges ?? [])].some(
        ({ id, selected }) => id === before?.drawn.focus && selected,
      ),
  },
  {
    id: 'arrow-keys-that-move-nothing',
    kind: 'deviation',
    source: `${decisions}, 12`,
    what: 'An arrow key that cannot move a node writes nothing. React Flow sends a change with the same position.',
    explains: ({ path, react, ours }, { input, before }) => {
      const [, id, position] = String(react)
        .split(' ')
        .slice(0, 4)
        .filter((word) => word !== 'position');
      const was = before?.nodes.find((node) => node.id === id)?.position;
      return (
        path === 'changes.node.position' &&
        input?.type === 'keydown' &&
        ours === undefined &&
        was !== undefined &&
        position === `${String(was.x)},${String(was.y)}`
      );
    },
  },
  {
    id: 'an-option-counts-at-once',
    kind: 'deviation',
    source: `${decisions}, 13`,
    what:
      'elevateNodesOnSelect moves the selected nodes when it changes. React Flow works the layers out again only when ' +
      'the nodes change.',
    explains: ({ path }, { earlier, input }) =>
      /^drawn\.nodes\.[^.]+\.z$/.test(path) &&
      [...earlier, input].some(
        (other) => other?.type === 'options' && other.settings.flow?.elevateNodesOnSelect !== undefined,
      ),
  },
];

/** Whether something limits where a node may go. */
const isHeld = (id: string, { nodes, options }: Moment): boolean =>
  options.nodeExtent !== undefined || nodes.some((node) => node.id === id && node.extent !== undefined);

function isDrawnTheSame(id: string, react: Frame, ours: Frame): boolean {
  const [left, right] = [react.drawn.nodes[id], ours.drawn.nodes[id]];
  return (['x', 'y', 'width', 'height'] as const).every(
    (name) => Math.abs((left?.[name] ?? Infinity) - (right?.[name] ?? -Infinity)) <= TOLERANCE,
  );
}
