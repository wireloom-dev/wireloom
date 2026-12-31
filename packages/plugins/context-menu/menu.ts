import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  booleanAttribute,
  computed,
  contentChildren,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectFlowRuntime, type KeySample } from '@wireloom/primitives';
import { placeMenu } from './place';
import { MENU_SESSION } from './session';
import { focusedElement, isInside } from './shadow-root';
import { formatShortcut } from './shortcut';
import type { ContextMenuTarget } from './types';

/** The name the element of a menu has in the element registry. */
const part = 'wlContextMenu';

/**
 * The element of a context menu, with the roles and keys of the WAI-ARIA menu pattern: the arrow keys, `Home`,
 * `End` and the first letter of an entry move the focus, `Escape` and `Tab` close the menu. Entries are
 * `button[wlMenuItem]`; put `role="separator"` between groups.
 *
 * It is a popover in the top layer, so no panel of the flow covers it, and it is placed inside the flow. Style
 * it as any element; its position is set by the directive.
 */
@Directive({
  selector: '[wlMenu]',
  exportAs: 'wlMenu',
  hostDirectives: [WlNoDrag, WlNoKey, WlNoPan, WlNoWheel],
  host: {
    role: 'menu',
    tabindex: '-1',
    popover: 'manual',
    // Give it a name of its own with `aria-label`.
    'aria-label': 'Context menu',
    '[attr.dir]': 'direction',
    '[style.position]': '"absolute"',
    '[style.margin]': '"0"',
    '[style.right]': '"auto"',
    '[style.bottom]': '"auto"',
    '[style.box-sizing]': '"border-box"',
    '[style.max-width.px]': 'maxWidth',
    '[style.max-height.px]': 'maxHeight',
  },
})
export class WlMenu {
  private readonly session = inject(MENU_SESSION);
  /** The writing direction of the page around the flow. */
  protected readonly direction = this.session.direction;
  /** A menu is no wider than the flow. */
  protected readonly maxWidth = this.session.bounds.width || null;
  /** A menu is no taller than the flow, and scrolls. */
  protected readonly maxHeight = this.session.bounds.height || null;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly items = contentChildren(WlMenuItem, { descendants: true });
  private readonly current = signal<WlMenuItem | null>(null);

  constructor() {
    const { input: pipeline, elements } = injectFlowRuntime();
    this.session.attach(this.element);
    const stops = [
      elements.register(this.element, { kind: 'custom', name: part, id: part }),
      pipeline.onKey((sample) => {
        if (sample?.down && isInside(sample.event, this.element)) this.key(sample);
      }),
      // The menu of the browser does not open on the menu.
      pipeline.onTarget('custom', 'context-menu', ({ part: hit, event }) => {
        if (hit.kind === 'custom' && hit.name === part) event.preventDefault();
      }),
      // The focus went elsewhere in the flow, or left it: a click outside.
      pipeline.onFocus((focus) => {
        if (!focus || !isInside(focus.event, this.element)) this.session.close(false);
      }),
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const stop of stops) stop();
    });
    afterNextRender(() => {
      this.place();
      const [first] = this.items();
      if (first) this.focus(first);
      else this.element.focus({ preventScroll: true });
    });
  }

  /** What the menu is about. */
  target(): ContextMenuTarget {
    return this.session.target;
  }

  /** Closes the menu. The focus goes back to where the menu was opened from. */
  close(): void {
    this.session.close(true);
  }

  /**
   * Whether an entry is the one `Tab` would reach.
   *
   * @internal
   */
  isCurrent(item: WlMenuItem): boolean {
    return (this.current() ?? this.items()[0]) === item;
  }

  private place(): void {
    const { point, bounds, direction } = this.session;
    // The top layer is above the panels of the flow. A browser without popovers shows the element where it is.
    if ('showPopover' in this.element) this.element.showPopover();
    const { offsetWidth: width, offsetHeight: height } = this.element;
    const { x, y } = placeMenu(point, { width, height }, bounds, direction === 'rtl');
    const view = this.document.defaultView;
    this.element.style.left = `${String(x + (view?.scrollX ?? 0))}px`;
    this.element.style.top = `${String(y + (view?.scrollY ?? 0))}px`;
  }

  private focus(item: WlMenuItem): void {
    this.current.set(item);
    item.element.focus();
  }

  private key(sample: KeySample): void {
    const { key, modifiers } = sample;
    if (key === 'Escape') {
      sample.preventDefault();
      this.session.close(true);
      return;
    }
    if (key === 'Tab') {
      // The browser goes on from where the menu was opened.
      this.session.close(true);
      return;
    }
    const items = untracked(this.items);
    const active = focusedElement(this.element, this.document);
    const at = items.findIndex((item) => item.element === active);
    const typed = key.length === 1 && key !== ' ' && !modifiers.control && !modifiers.alt && !modifiers.meta;
    let next: WlMenuItem | undefined;
    if (key === 'ArrowDown') next = items[(at + 1) % items.length];
    else if (key === 'ArrowUp') next = items.at(at <= 0 ? -1 : at - 1);
    else if (key === 'Home') next = items[0];
    else if (key === 'End') next = items.at(-1);
    else if (typed) {
      const letter = key.toLocaleLowerCase();
      next = [...items.slice(at + 1), ...items.slice(0, at + 1)].find((item) =>
        item.element.textContent.trim().toLocaleLowerCase().startsWith(letter),
      );
    } else return;
    sample.preventDefault();
    if (next) this.focus(next);
  }
}

/**
 * An entry of a `wlMenu`. With the id of a command it runs that command with the target of the menu as input,
 * is disabled while the command cannot run, and shows the key bound to the command. A disabled entry can still
 * be focused, as the menu pattern has it.
 *
 * @example
 * ```html
 * <button wlMenuItem="selection.selectAll">Select all</button>
 * <button wlMenuItem (activate)="rename($event)">Rename</button>
 * ```
 */
@Component({
  selector: 'button[wlMenuItem]',
  exportAs: 'wlMenuItem',
  template: `<ng-content />
    @if (shortcut(); as keys) {
      <kbd aria-hidden="true">{{ keys.label }}</kbd>
    }`,
  encapsulation: ViewEncapsulation.None,
  host: {
    type: 'button',
    role: 'menuitem',
    '[attr.tabindex]': 'menu.isCurrent(this) ? 0 : -1',
    '[attr.aria-disabled]': 'isDisabled() ? true : null',
    '[attr.aria-keyshortcuts]': 'shortcut()?.aria ?? null',
    '(click)': 'run()',
  },
})
export class WlMenuItem {
  /** The id of the command, or nothing for an entry that only tells `(activate)`. */
  readonly wlMenuItem = input<string>('');

  /** The input of the command, instead of the target of the menu. */
  readonly wlMenuInput = input<unknown>();

  /** Disables the entry beside what the command says, for what depends on the target. */
  readonly wlMenuDisabled = input(false, { transform: booleanAttribute });

  /** When the entry is chosen, after its command was started. */
  readonly activate = output<ContextMenuTarget>();

  /** The button. */
  readonly element = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;

  /** The menu of the entry. */
  protected readonly menu = inject(WlMenu);
  private readonly session = inject(MENU_SESSION);
  private readonly runtime = injectFlowRuntime();
  private readonly document = inject(DOCUMENT);

  private readonly available = computed(() => {
    const id = this.wlMenuItem();
    return id ? this.runtime.commands.canExecute(id) : null;
  });
  /** Whether the entry cannot be chosen now. */
  readonly isDisabled = computed(() => this.wlMenuDisabled() || this.available()?.() === false);

  /** The key bound to the command, as the entry shows it. */
  protected readonly shortcut = computed((): { readonly label: string; readonly aria: string } | null => {
    const id = this.wlMenuItem();
    // A binding with an input or a condition of its own does something else than this entry.
    const binding =
      id &&
      this.runtime.keymap
        .bindings()
        .find((other) => other.command === id && !other.when && !other.inputFor && other.input === undefined);
    if (!binding) return null;
    const { keyCode } = binding;
    const chord = typeof keyCode === 'string' ? keyCode : keyCode[0];
    if (chord === undefined) return null;
    return formatShortcut(chord, this.document.defaultView?.navigator.userAgent.includes('Mac') ?? false);
  });

  /** Chooses the entry, as a click does. */
  run(): void {
    if (untracked(this.isDisabled)) return;
    const id = this.wlMenuItem();
    const { target } = this.session;
    if (id) void this.runtime.commands.execute(id, untracked(this.wlMenuInput) ?? target);
    this.activate.emit(target);
    this.session.close(true);
  }
}
