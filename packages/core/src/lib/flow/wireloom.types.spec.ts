import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node, Viewport, XYPosition } from '@wireloom/kernel';
import { WlEdge, WlFlow, WlNode, type EdgeEvent, type NodeEvent } from '@wireloom/primitives';
import { ConnectionLineTemplate } from '../connection-line';
import { WlEdgeType } from '../edges';
import { WlNodeType } from '../nodes';
import { Wireloom } from './wireloom';

type TaskNode = Node<{ title: string }, 'task'>;
type NoteNode = Node<{ text: string }, 'note'>;
type AppNode = TaskNode | NoteNode;
type AppEdge = Edge<{ weight: number }, 'weighted'>;

/** Rejects `any`, which would accept every handler. */
type Known<T> = 0 extends 1 & T ? never : T;

/*
 * The compiler checks these templates when the specs are built: what each `$event` and `let-`
 * variable is, and that signals of plain types can be bound both ways.
 */
@Component({
  imports: [ConnectionLineTemplate, WlEdgeType, WlNodeType, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [(viewport)]="viewport"
      [isValidConnection]="isValid"
      (nodeClick)="node($event); title(known($event).node)"
      (edgeClick)="edge($event); weight(known($event).edge)"
      (nodesInitialized)="nothing()"
      fitView
      snapToGrid="false"
      minZoom="0.2"
      #flow="wireloom"
    >
      <ng-template wlNodeType="task" [wlNodeTypeOf]="nodes()" let-node let-data="data" let-selected="selected">
        {{ known(node).data.title }} {{ data.title }} {{ selected ? 1 : 0 }}
      </ng-template>
      <ng-template wlEdgeType="weighted" [wlEdgeTypeOf]="edges()" let-edge let-x="sourceX">
        <svg:text [attr.x]="x">{{ known(edge).data?.weight }}</svg:text>
      </ng-template>
      <ng-template wlConnectionLine let-connection let-path="path">
        <svg:path [attr.d]="path" [class.bad]="known(connection).isValid === false" />
      </ng-template>
      <button (click)="title(flow.instance.getNode('a'))">title</button>
    </wire-loom>
    <wire-loom [nodes]="nodes()" [defaultEdges]="edges()" />
    <wire-loom />
  `,
})
class DataDriven {
  readonly nodes = signal<AppNode[]>([]);
  readonly edges = signal<AppEdge[]>([]);
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly isValid = (): boolean => true;
  known<T>(value: Known<T>): Known<T> {
    return value;
  }
  node(event: NodeEvent<AppNode>): AppNode {
    return event.node;
  }
  edge(event: EdgeEvent<AppEdge>): AppEdge {
    return event.edge;
  }
  title(node: AppNode | undefined): string {
    return node?.type === 'task' ? node.data.title : '';
  }
  weight(edge: AppEdge): number | undefined {
    return edge.data?.weight;
  }
  nothing(): void {
    return;
  }
}

@Component({
  imports: [WlEdge, WlFlow, WlNode],
  template: `
    <div wlFlow [nodesOf]="tasks" (nodeClick)="done(known($event).node)">
      <p wlNode id="a" [(position)]="position" [(selected)]="selected" hidden></p>
      <svg><g wlEdge id="e" source="a" target="b" [(selected)]="selected"></g></svg>
    </div>
  `,
})
class Declarative {
  readonly tasks: TaskNode[] = [];
  readonly position = signal<XYPosition>({ x: 0, y: 0 });
  readonly selected = signal(false);
  known<T>(value: Known<T>): Known<T> {
    return value;
  }
  done(node: TaskNode): string {
    return node.data.title;
  }
}

describe('the types of templates', () => {
  it.each([DataDriven, Declarative])('compile and render: %s', async (page) => {
    const fixture = TestBed.createComponent<unknown>(page);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).children.length).toBeGreaterThan(0);
  });
});
