import {
  Component,
  Directive,
  Injectable,
  ViewEncapsulation,
  inject,
  input,
  resource,
  signal,
  type Provider,
  type Type,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators, type ValidationErrors } from '@angular/forms';
import { FormField, debounce, min, required, validate, validateAsync } from '@angular/forms/signals';
import {
  FlowProvider,
  NODE_ID,
  WlNoDrag,
  Wireloom,
  applyNodeChanges,
  type CommittedTransaction,
  type Node,
  type NodeChangeset,
  type NodeTypes,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { bindNodeForm, injectNodeForm, type NodeFormOptions } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

export interface Task extends Record<string, unknown> {
  title: string;
  /** At least 1. */
  count: number;
  size: { width: string };
  /** With `slow` in it the check of a server takes until `answer()`, and `taken` is refused. */
  name: string;
}

/** Counts how often the view of each node runs, and stands in for a server that checks names. */
@Injectable({ providedIn: 'root' })
export class Outside {
  private counts: Record<string, number> = {};
  private readonly waiting: (() => void)[] = [];

  count(id: string): string {
    this.counts[id] = (this.counts[id] ?? 0) + 1;
    return '';
  }
  /** The runs since the last call. */
  take(): Record<string, number> {
    const { counts } = this;
    this.counts = {};
    return counts;
  }
  isFree(name: string): Promise<boolean> {
    if (!name.includes('slow')) return Promise.resolve(true);
    return new Promise((done) => {
      this.waiting.push(() => {
        done(!name.includes('taken'));
      });
    });
  }
  answer(): void {
    for (const next of this.waiting.splice(0)) next();
  }
}

/** A rule of the form as a whole. */
const isTooMuch = ({ title, count }: Partial<Task>): boolean => title === 'small' && (count ?? 0) > 5;

/** The node around the fields, or the one of the input. */
function optionsOf(nodeId: () => string | null): NodeFormOptions {
  return inject(NODE_ID, { optional: true }) ? {} : { nodeId, label: 'panel' };
}

@Component({
  selector: 'app-signal-fields',
  imports: [FormField, WlNoDrag],
  template: `
    <div wlNoDrag>
      <input class="title" [formField]="form.title" />
      <input class="count" type="number" [formField]="form.count" />
      <input class="width" [formField]="form.size.width" />
      <input class="name" [formField]="form.name" />
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class SignalFields {
  readonly nodeId = input<string | null>(null);
  private readonly outside = inject(Outside);
  readonly form = injectNodeForm<Task>(
    (task) => {
      required(task.title);
      min(task.count, 1);
      validate(task, ({ value }) => (isTooMuch(value()) ? { kind: 'tooMuch' } : undefined));
      validateAsync(task.name, {
        params: ({ value }) => value(),
        factory: (params) => resource({ params, loader: ({ params: name }) => this.outside.isFree(name) }),
        onSuccess: (isFree: boolean | undefined) => (isFree === false ? { kind: 'taken' } : undefined),
        onError: () => undefined,
      });
    },
    { ...optionsOf(this.nodeId), defaults: { title: 'Untitled', count: 1, size: { width: 'auto' }, name: '' } },
  );
  isTouched = (): boolean => this.form().touched() || this.form().dirty();
  isValid = (): boolean => this.form().valid();
  isPending = (): boolean => this.form().pending();
}

@Component({
  selector: 'app-reactive-fields',
  imports: [ReactiveFormsModule, WlNoDrag],
  template: `
    <form wlNoDrag [formGroup]="form">
      <input class="title" formControlName="title" />
      <input class="count" type="number" formControlName="count" />
      <ng-container formGroupName="size"><input class="width" formControlName="width" /></ng-container>
      <input class="name" formControlName="name" />
    </form>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class ReactiveFields {
  readonly nodeId = input<string | null>(null);
  private readonly outside = inject(Outside);
  readonly form = bindNodeForm(
    new FormGroup(
      {
        title: new FormControl('Untitled', {
          nonNullable: true,
          validators: (control) => Validators.required(control),
        }),
        count: new FormControl(1, { nonNullable: true, validators: Validators.min(1) }),
        size: new FormGroup({ width: new FormControl('auto', { nonNullable: true }) }),
        name: new FormControl('', {
          nonNullable: true,
          asyncValidators: async ({ value }): Promise<ValidationErrors | null> =>
            (await this.outside.isFree(value as string)) ? null : { taken: true },
        }),
      },
      { validators: ({ value }) => (isTooMuch(value as Partial<Task>) ? { tooMuch: true } : null) },
    ),
    optionsOf(this.nodeId),
  );
  isTouched = (): boolean => this.form.touched || this.form.dirty;
  isValid = (): boolean => this.form.valid;
  isPending = (): boolean => this.form.pending;
}

/** The view of a node shows its title and counts. The fields are a part of it. */
@Directive()
export abstract class TaskNode {
  readonly id = input.required<string>();
  readonly data = input.required<Task>();
  readonly outside = inject(Outside);
}

@Component({
  selector: 'app-signal-node',
  imports: [SignalFields],
  template: `{{ outside.count(id()) }}<b>{{ data().title }}</b
    ><app-signal-fields />`,
  encapsulation: ViewEncapsulation.None,
})
export class SignalNode extends TaskNode {}

@Component({
  selector: 'app-reactive-node',
  imports: [ReactiveFields],
  template: `{{ outside.count(id()) }}<b>{{ data().title }}</b
    ><app-reactive-fields />`,
  encapsulation: ViewEncapsulation.None,
})
export class ReactiveNode extends TaskNode {}

@Component({
  selector: 'app-seldom-node',
  imports: [FormField, ReactiveFormsModule],
  template: `
    <input class="title" [formField]="form.title" />
    <input class="name" [formField]="form.name" />
    <input class="count" [formControl]="group.controls.count" />
  `,
  encapsulation: ViewEncapsulation.None,
})
export class SeldomNode {
  readonly form = injectNodeForm<Pick<Task, 'title' | 'name'>>(
    (task) => {
      debounce(task.title, 20);
      debounce(task.name, 'blur');
    },
    { defaults: { title: '', name: '' } },
  );
  readonly group = bindNodeForm(new FormGroup({ count: new FormControl('', { updateOn: 'blur' }) }));
}

export const task = (id: string, x: number, data: Partial<Task>, type = 'task'): Node => ({
  id,
  type,
  position: { x, y: 0 },
  data,
});

/** `a` has every field, `b` none of them. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    task('a', 0, { title: 'Draft', count: 3, size: { width: '10' }, name: 'first', other: 'kept' }),
    task('b', 300, {}),
  ]);
  readonly nodeTypes = signal<NodeTypes>({});
  readonly selected = signal<string | null>('a');
}

@Component({
  imports: [Wireloom],
  template: `<wire-loom [nodeTypes]="nodeTypes()" [(nodes)]="nodes" />`,
  encapsulation: ViewEncapsulation.None,
})
export class InNodes extends Page {}

/** An application that keeps a copy of everything, as many stores do. */
@Component({
  imports: [Wireloom],
  template: `<wire-loom controlled [nodeTypes]="nodeTypes()" [nodes]="nodes()" (nodeChanges)="keep($event)" />`,
  encapsulation: ViewEncapsulation.None,
})
export class WithStore extends Page {
  readonly told: string[] = [];
  keep(changes: NodeChangeset): void {
    this.told.push(...changes.toArray().flatMap(({ type }) => (type === 'data' ? [type] : [])));
    this.nodes.update((nodes) => structuredClone(applyNodeChanges(nodes, changes.toArray())));
  }
}

@Component({
  selector: 'app-signal-panel',
  imports: [FlowProvider, SignalFields, Wireloom],
  template: `<wl-flow-provider>
    <app-signal-fields [nodeId]="selected()" /><wire-loom [(nodes)]="nodes" />
  </wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class SignalPanel extends Page {}

@Component({
  selector: 'app-reactive-panel',
  imports: [FlowProvider, ReactiveFields, Wireloom],
  template: `<wl-flow-provider>
    <app-reactive-fields [nodeId]="selected()" /><wire-loom [(nodes)]="nodes" />
  </wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class ReactivePanel extends Page {}

export type FieldName = 'title' | 'count' | 'width' | 'name';

/** Opens a page. */
export async function open<T extends Page>(page: Type<T>, nodeTypes: NodeTypes = {}, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  fixture.componentInstance.nodeTypes.set(nodeTypes);
  document.body.append(fixture.nativeElement as Element);
  const flow = FlowHarness.find(fixture);
  /** Until the page is at rest, also what the checks of a server have led to. */
  const settle = async () => {
    await fixture.whenStable();
    await flow.settle();
  };
  await settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  const outside = TestBed.inject(Outside);
  outside.take();
  const field = (name: FieldName, id?: string): HTMLInputElement => {
    const root = id === undefined ? (fixture.nativeElement as HTMLElement) : flow.node(id).element;
    const found = root.querySelector<HTMLInputElement>(`input.${name}`);
    if (!found) throw new Error(`No field ${name}.`);
    return found;
  };
  return {
    fixture,
    flow,
    page: fixture.componentInstance,
    steps,
    outside,
    settle,
    field,
    /** Puts a text into a field, as the browser does with one key. */
    type: async (name: FieldName, value: string, id?: string) => {
      const element = field(name, id);
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      await flow.settle();
    },
    data: (id = 'a') => flow.runtime.nodes.node(id)?.data as Partial<Task>,
    write: async (data: Partial<Task>, origin: 'remote' | 'agent' | 'api' = 'remote', id = 'a') => {
      flow.runtime.transactions.transact(
        () => {
          flow.runtime.nodes.updateNodeData(id, data);
        },
        { origin },
      );
      await settle();
    },
    undo: async () => {
      const step = steps.at(-1);
      flow.runtime.transactions.commit(step?.inverse ?? {}, { origin: 'history' });
      await settle();
    },
  };
}
