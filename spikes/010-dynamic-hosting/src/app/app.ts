import { PlatformLocation } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { TaskCard } from './types';
import { Flow } from '../hosting/flow';
import { WlEdgeType, WlNodeType } from '../hosting/templates';
import {
  Badge,
  ButtonEdge,
  CardNode,
  CounterNode,
  LabelledEdge,
  line,
  StraightEdge,
  TitleNode,
  type DemoEdge,
  type DemoNode,
} from './types';

function demoNodes(prefix: string): DemoNode[] {
  return [
    { id: `${prefix}1`, type: 'title', position: { x: 0, y: 0 }, data: { title: 'first' } },
    { id: `${prefix}2`, type: 'counter', position: { x: 200, y: 60 }, data: { start: 5 } },
    { id: `${prefix}3`, type: 'card', position: { x: 400, y: 120 }, data: { title: 'third' } },
  ];
}

function demoEdges(prefix: string): DemoEdge[] {
  const ends = { source: `${prefix}1`, target: `${prefix}2` };
  return [
    { id: `${prefix}e1`, type: 'straight', ...ends },
    {
      id: `${prefix}e2`,
      type: 'labelled',
      source: `${prefix}2`,
      target: `${prefix}3`,
      label: 'two',
      data: { weight: 2 },
    },
    { id: `${prefix}e3`, type: 'button', source: `${prefix}1`, target: `${prefix}3` },
  ];
}

@Component({
  selector: 'app-root',
  imports: [Flow, WlNodeType, WlEdgeType, TaskCard, Badge],
  template: `
    <button type="button" id="update" (click)="update()">update</button>
    <button type="button" id="add" (click)="add()">add</button>

    <section id="components">
      <spike-flow
        [nodes]="componentNodes()"
        [edges]="componentEdges()"
        [nodeTypes]="nodeTypes"
        [edgeTypes]="edgeTypes"
        [strategy]="strategy"
      />
    </section>

    <section id="templates">
      <spike-flow [nodes]="templateNodes()" [edges]="templateEdges()">
        <ng-template wlNodeType="title" [wlNodeTypeOf]="templateNodes()" let-node>
          <strong class="title">{{ node.data.title }}</strong>
          <em class="selected">{{ node.selected }}</em>
          <app-badge />
        </ng-template>
        <ng-template
          wlNodeType="counter"
          [wlNodeTypeOf]="templateNodes()"
          let-data="data"
          let-x="positionAbsoluteX"
        >
          <button type="button" class="count">{{ data.start }}</button>
          <span class="x">{{ x }}</span>
        </ng-template>
        <ng-template wlNodeType="card" [wlNodeTypeOf]="templateNodes()" let-node>
          <span class="title">{{ node.data.title }}</span>
        </ng-template>

        <ng-template wlEdgeType="straight" [wlEdgeTypeOf]="templateEdges()" let-edge>
          <svg:path class="path" [attr.d]="line(edge)" />
        </ng-template>
        <ng-template wlEdgeType="labelled" [wlEdgeTypeOf]="templateEdges()" let-edge>
          <svg:path class="path" [attr.d]="line(edge)" />
          <svg:text class="label" [attr.x]="edge.targetX" [attr.y]="edge.targetY">
            {{ edge.label }} {{ edge.data?.weight }}
          </svg:text>
        </ng-template>
        <ng-template wlEdgeType="button" let-edge>
          <svg:g class="button">
            <circle r="6" [attr.cx]="edge.sourceX" [attr.cy]="edge.sourceY" />
          </svg:g>
        </ng-template>
      </spike-flow>
    </section>

    <section id="declarative" class="flow">
      <app-task-card
        id="d1"
        title="declared"
        [position]="position()"
        (positionChange)="position.set($event)"
      />
      <output id="position">{{ position().x }}</output>
    </section>
  `,
})
export class App {
  protected readonly nodeTypes = { title: TitleNode, counter: CounterNode, card: CardNode };
  protected readonly edgeTypes = {
    straight: StraightEdge,
    labelled: LabelledEdge,
    button: ButtonEdge,
  };
  protected readonly line = line;
  /** `?strategy=insert` is the negative half of the hydration experiment. */
  protected readonly strategy = inject(PlatformLocation).search.includes('strategy=insert')
    ? 'insert'
    : 'container';

  protected readonly componentNodes = signal(demoNodes('c'));
  protected readonly componentEdges = signal(demoEdges('c'));
  protected readonly templateNodes = signal(demoNodes('t'));
  protected readonly templateEdges = signal(demoEdges('t'));
  protected readonly position = signal({ x: 0, y: 0 });

  protected update(): void {
    const move = (node: DemoNode): DemoNode => ({
      ...node,
      selected: true,
      position: { x: node.position.x + 7, y: node.position.y },
    });
    this.componentNodes.update((nodes) => nodes.map(move));
    this.templateNodes.update((nodes) => nodes.map(move));
  }

  /** Views created on the client only, after hydration. */
  protected add(): void {
    for (const [prefix, nodes, edges] of [
      ['c', this.componentNodes, this.componentEdges],
      ['t', this.templateNodes, this.templateEdges],
    ] as const) {
      nodes.update((list) => [
        ...list,
        { id: `${prefix}4`, type: 'title', position: { x: 0, y: 200 }, data: { title: 'added' } },
      ]);
      edges.update((list) => [
        ...list,
        { id: `${prefix}e4`, type: 'straight', source: `${prefix}1`, target: `${prefix}4` },
      ]);
    }
  }
}
