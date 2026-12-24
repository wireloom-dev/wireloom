import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectFlowRuntime, injectNodeContext } from '@wireloom/primitives';
import type { Node } from '@wireloom/kernel';
import { SHAPE_LABELS } from './labels';
import { defaultShapeSize, shapeOutline, toShapeType } from './outlines';
import { addTextEditor } from './text-editing';

/** The `data` of a shape node. Every field may be missing. */
export interface ShapeData extends Record<string, unknown> {
  /** The text. It is shown as it is, never as HTML. */
  readonly label?: string;
  /** The colour inside the outline, any CSS colour. */
  readonly fill?: string;
  /** The colour of the outline. */
  readonly stroke?: string;
  /** The width of the outline. */
  readonly strokeWidth?: number;
  /** The colour of the text. */
  readonly color?: string;
}

/** A shape node, for the types of an application. */
export type ShapeNodeType = Node<ShapeData>;

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const share = (value: number, of: number): string => `${String(of > 0 ? (value / of) * 100 : 0)}%`;

/**
 * Draws a shape, a note, an annotation or a text, by the type of its node. Its handles are on the outline, it can be
 * resized while it is selected, and its text is edited in place.
 *
 * Text can be edited and the node resized while it is draggable or selectable: in a flow that is locked, with
 * `nodesDraggable` and `elementsSelectable` off, neither is possible.
 */
@Component({
  selector: 'wl-shape-node',
  imports: [Handle, NodeResizer, WlNoDrag, WlNoKey, WlNoPan, WlNoWheel],
  template: `
    <wl-node-resizer [isVisible]="node.selected() && editable()" minWidth="24" minHeight="24" />
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      style="position: absolute; inset: 0; overflow: visible"
      [attr.viewBox]="viewBox()"
    >
      @if (outline().path; as path) {
        <path
          class="wl-shape-outline"
          stroke-linejoin="round"
          [attr.d]="path"
          [style.fill]="outline().closed ? fill() : 'none'"
          [style.stroke]="stroke()"
          [style.stroke-width]="strokeWidth()"
        />
      }
      @if (outline().detail; as detail) {
        <path
          class="wl-shape-detail"
          fill="none"
          stroke-linejoin="round"
          [attr.d]="detail"
          [style.stroke]="stroke()"
          [style.stroke-width]="strokeWidth()"
        />
      }
    </svg>
    <div
      class="wl-shape-text"
      style="position: absolute; display: flex; flex-direction: column; justify-content: center; overflow: hidden"
      [style.align-items]="aligned() ? 'flex-start' : 'center'"
      [style.left.px]="outline().textBox.x"
      [style.top.px]="outline().textBox.y"
      [style.width.px]="outline().textBox.width"
      [style.height.px]="outline().textBox.height"
      [style.color]="color()"
    >
      @if (editing()) {
        <textarea
          #field
          wlNoDrag
          wlNoKey
          wlNoPan
          wlNoWheel
          class="wl-shape-field"
          spellcheck="true"
          style="
            box-sizing: border-box;
            width: 100%;
            height: 100%;
            min-height: 1.5em;
            margin: 0;
            padding: 0;
            border: 0;
            resize: none;
            background: transparent;
            color: inherit;
            font: inherit;
            user-select: text;
            cursor: text;
          "
          [attr.aria-label]="labels.textField"
          [style.text-align]="aligned() ? 'start' : 'center'"
          (input)="draft = field.value"
          (blur)="finish(true)"
          (keydown)="key($event)"
        ></textarea>
      } @else {
        <span
          class="wl-shape-label"
          style="max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere"
          [style.text-align]="aligned() ? 'start' : 'center'"
          >{{ label() }}</span
        >
      }
    </div>
    @for (handle of outline().handles; track handle.side) {
      <wl-handle
        style="right: auto; bottom: auto; transform: translate(-50%, -50%)"
        [id]="handle.side"
        [type]="handle.type"
        [position]="handle.side"
        [connectable]="node.isConnectable()"
        [style.left]="left(handle.x)"
        [style.top]="top(handle.y)"
      />
    }
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    style: 'display: block; position: relative; font-size: 12px',
    '[style.width]': 'hostWidth()',
    '[style.height]': 'hostHeight()',
  },
})
export class ShapeNode {
  /** The node around the shape. */
  protected readonly node = injectNodeContext<ShapeNodeType>();
  private readonly runtime = injectFlowRuntime();
  /** The texts for assistive technology. */
  protected readonly labels = inject(SHAPE_LABELS);

  private readonly shape = computed(() => toShapeType(this.node.type() ?? ''));
  /** The node of the application, for the size it states. */
  private readonly own = computed(() => this.runtime.nodes.node(this.node.id()));

  /**
   * The size by the node alone: `width` and `height`, or `initialWidth` and `initialHeight`, or the default of the
   * shape. It never waits for a measurement. So the server draws the same picture, and in the browser the handles move
   * in the same change detection as the box of the node, before that is measured again.
   */
  private readonly size = computed(
    () => {
      const own = this.own();
      const fallback = defaultShapeSize(this.shape());
      return {
        width: own?.width ?? own?.initialWidth ?? fallback.width,
        height: own?.height ?? own?.initialHeight ?? fallback.height,
      };
    },
    { equal: (a, b) => a.width === b.width && a.height === b.height },
  );
  /**
   * A node with a size is filled. Without one the content says how large the node is: `initialWidth` too, because the
   * flow takes it from the node once that is measured.
   */
  protected readonly hostWidth = computed(() =>
    this.own()?.width === undefined ? `${String(this.size().width)}px` : '100%',
  );
  /** The height of the shape, as CSS. */
  protected readonly hostHeight = computed(() =>
    this.own()?.height === undefined ? `${String(this.size().height)}px` : '100%',
  );
  /** The paths, the handles and the box of the text at the size of the node. */
  protected readonly outline = computed(() => shapeOutline(this.shape(), this.size().width, this.size().height));
  /** The coordinates of the picture, which are those of the node. */
  protected readonly viewBox = computed(() => `0 0 ${String(this.size().width)} ${String(this.size().height)}`);
  /** Text of a note or an annotation starts at the left, as writing does. */
  protected readonly aligned = computed(() => this.shape() === 'note' || this.shape() === 'annotation');

  /** The text of the data. */
  protected readonly label = computed(() => {
    const label = this.node.data().label;
    return typeof label === 'string' ? label : '';
  });
  /** The colour inside the outline. */
  protected readonly fill = computed(
    () =>
      text(this.node.data().fill) ??
      (this.shape() === 'note'
        ? 'var(--wl-note-background-color, light-dark(#fff3a6, #4d4416))'
        : 'var(--xy-node-background-color, var(--xy-node-background-color-default))'),
  );
  /** The colour of the outline. */
  protected readonly stroke = computed(
    () => text(this.node.data().stroke) ?? 'var(--wl-shape-stroke-color, light-dark(#1a192b, #8d8d99))',
  );
  /** A selected shape has a thicker line, also where the resizer is not there. */
  protected readonly strokeWidth = computed(() => {
    const width = this.node.data().strokeWidth;
    return (typeof width === 'number' ? width : 1) + (this.node.selected() ? 1 : 0);
  });
  /** The colour of the text. */
  protected readonly color = computed(
    () => text(this.node.data().color) ?? 'var(--xy-node-color, var(--xy-node-color-default))',
  );

  /** Whether the text may be edited and the node resized. */
  protected readonly editable = computed(() => this.node.draggable() || this.node.selectable());
  /** It closes without a change when the flow is locked meanwhile. */
  protected readonly editing = linkedSignal<boolean, boolean>({
    source: this.editable,
    computation: (editable, before) => editable && (before?.value ?? false),
  });
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');
  /** What the field has, kept here because it must survive the view of the field. */
  protected draft = '';

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Keys, pointer and commands are of the browser.
    afterNextRender(() => {
      const remove = addTextEditor(
        this.runtime,
        untracked(() => this.node.id()),
        {
          canEdit: () => untracked(this.editable),
          start: () => this.start(),
        },
      );
      destroyRef.onDestroy(remove);
    });
    afterRenderEffect(() => {
      const element = this.field()?.nativeElement;
      if (!element) return;
      element.value = this.draft;
      element.focus({ preventScroll: true });
      element.select();
    });
    // A node that scrolls out of the view takes its field with it: what was typed is kept.
    destroyRef.onDestroy(() => {
      this.finish(true);
    });
  }

  /** Where a handle is from the left, as a share of the width. */
  protected left(x: number): string {
    return share(x, this.size().width);
  }

  /** Where a handle is from the top, as a share of the height. */
  protected top(y: number): string {
    return share(y, this.size().height);
  }

  private start(): boolean {
    return untracked(() => {
      if (!this.editable()) return false;
      if (!this.editing()) {
        this.draft = this.label();
        this.editing.set(true);
      }
      return true;
    });
  }

  /** Closes the field. Keeping a changed text is one transaction, so one undo takes it back. */
  protected finish(keep: boolean): void {
    untracked(() => {
      if (!this.editing()) return;
      this.editing.set(false);
      const label = this.draft;
      if (!keep || label === this.label()) return;
      const id = this.node.id();
      this.runtime.transactions.transact(
        () => {
          this.runtime.nodes.updateNodeData(id, { label });
        },
        { origin: 'user', label: 'shapes.text' },
      );
    });
  }

  /** Keeps the text with Ctrl+Enter or Cmd+Enter, and gives it up with Escape. */
  protected key(event: KeyboardEvent): void {
    // While an input method composes, these keys are its own.
    if (event.isComposing) return;
    const gives = event.key === 'Escape';
    if (!gives && !(event.key === 'Enter' && (event.ctrlKey || event.metaKey))) return;
    event.preventDefault();
    this.finish(!gives);
    // Back to the node, for who works with the keyboard.
    (this.runtime.elements.elementOf('node', untracked(this.node.id)) as HTMLElement | null)?.focus({
      preventScroll: true,
    });
  }
}
