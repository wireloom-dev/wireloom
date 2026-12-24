import { Component, ViewEncapsulation, computed, signal, type WritableSignal } from '@angular/core';
import type { Connection, XYPosition } from '@wireloom/kernel';
import {
  WlConnectionLine,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlViewport,
  type FlowSelection,
} from '@wireloom/primitives';

/** A task of the application. What the user can change on the page is a signal. */
interface Task {
  readonly id: string;
  readonly title: string;
  readonly position: WritableSignal<XYPosition>;
  readonly selected: WritableSignal<boolean>;
}

interface Dependency {
  readonly before: string;
  readonly after: string;
}

function task(id: string, title: string, x: number, y: number): Task {
  return { id, title, position: signal({ x, y }), selected: signal(false) };
}

/** A list of the application, rendered with `@for`. To add or remove a node is to add or remove an item. */
@Component({
  selector: 'app-declarative-list',
  imports: [WlConnectionLine, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView [beforeDelete]="allowed" (connect)="link($event)" (delete)="remove($event)">
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (link of links(); track link) {
            <g
              wlEdge
              tabindex="0"
              [id]="link.before + '-' + link.after"
              [source]="link.before"
              [target]="link.after"
              [class.selected]="edge.selected()"
              #edge="wlEdge"
            >
              <path [attr.d]="edge.path()" />
            </g>
          }
          <g wlConnectionLine #line="wlConnectionLine"><path [attr.d]="line.path()" /></g>
        </svg>
        @for (task of tasks(); track task.id) {
          <div wlNode tabindex="0" [id]="task.id" [(position)]="task.position" [(selected)]="task.selected">
            <i wlHandle type="target" position="top"></i>
            {{ task.title }}
            <i wlHandle type="source" position="bottom"></i>
          </div>
        } @empty {
          <p>Nothing to do.</p>
        }
      </div>
      <div class="tools">
        <button type="button" (click)="add()">Add a task</button>
        <button type="button" (click)="reverse()">Reverse the order</button>
        <label><input type="checkbox" (change)="locked.set(lock.checked)" #lock /> Keep everything</label>
        <output>{{ tasks().length }} tasks, {{ chosen() }} selected</output>
      </div>
    </div>
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeList {
  protected readonly tasks = signal<readonly Task[]>([
    task('plan', 'Plan', 100, 0),
    task('build', 'Build', 0, 140),
    task('test', 'Test', 220, 140),
  ]);
  protected readonly links = signal<readonly Dependency[]>([{ before: 'plan', after: 'build' }]);
  protected readonly locked = signal(false);
  protected readonly chosen = computed(() => this.tasks().filter(({ selected }) => selected()).length);
  private added = 0;

  /** Asked before anything is deleted. */
  protected readonly allowed = (): boolean => !this.locked();

  protected add(): void {
    this.added++;
    const number = this.added.toString();
    const next = task(`task-${number}`, `Task ${number}`, 240 + this.added * 20, this.added * 20 - 20);
    this.tasks.update((tasks) => [...tasks, next]);
  }

  protected reverse(): void {
    this.tasks.update((tasks) => [...tasks].reverse());
  }

  protected link({ source, target }: Connection): void {
    this.links.update((links) => [...links, { before: source, after: target }]);
  }

  /** The flow says what the user wants to be gone. It is gone when the list no longer has it. */
  protected remove({ nodes, edges }: FlowSelection): void {
    const [tasks, links] = [nodes, edges].map((gone) => new Set(gone.map(({ id }) => id)));
    this.tasks.update((all) => all.filter(({ id }) => !tasks?.has(id)));
    this.links.update((all) => all.filter(({ before, after }) => !links?.has(`${before}-${after}`)));
  }
}
