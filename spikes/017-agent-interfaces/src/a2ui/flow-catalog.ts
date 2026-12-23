// A `Flow` component in a custom catalog of the A2UI Angular renderer.
import {
  BasicCatalogBase,
  CatalogComponent,
  ComponentHostComponent,
  createComponentImplementation,
  type Child,
} from '@a2ui/angular';
import type { ComponentApi } from '@a2ui/web_core';
import { ActionSchema, ChildListSchema, DynamicStringSchema, DynamicValueSchema } from '@a2ui/web_core/v1_0';
import { Component, computed } from '@angular/core';
import { z } from 'zod';
import { validate, type JsonSchema } from '../tools/json-schema';

export const CATALOG_ID = 'https://example.com/catalogs/wireloom-spike.json';

export const FlowApi = {
  name: 'Flow',
  schema: z.object({
    nodes: DynamicValueSchema,
    edges: DynamicValueSchema,
    selected: DynamicStringSchema.optional(),
    onSelect: ActionSchema.optional(),
    children: ChildListSchema.optional(),
  }),
} satisfies ComponentApi;

const text: JsonSchema = { type: 'string', maxLength: 200 };
const values: JsonSchema = {
  type: 'object',
  properties: {
    nodes: {
      type: 'array',
      maxItems: 500,
      items: {
        type: 'object',
        properties: { id: text, label: text, x: { type: 'number' }, y: { type: 'number' }, slot: text },
        required: ['id', 'x', 'y'],
      },
    },
    edges: {
      type: 'array',
      maxItems: 1000,
      items: { type: 'object', properties: { source: text, target: text }, required: ['source', 'target'] },
    },
  },
  required: ['nodes', 'edges'],
};
interface Values {
  nodes: { id: string; label?: string; x: number; y: number; slot?: string }[];
  edges: { source: string; target: string }[];
}

@Component({
  selector: 'spike-a2ui-flow',
  imports: [ComponentHostComponent],
  template: `
    <div style="position: relative; height: 200px; width: 420px; border: 1px solid #999">
      <svg width="420" height="200" style="position: absolute">
        @for (edge of value().edges; track $index) {
          <line
            [attr.x1]="at(edge.source).x"
            [attr.y1]="at(edge.source).y"
            [attr.x2]="at(edge.target).x"
            [attr.y2]="at(edge.target).y"
            stroke="#333"
          />
        }
      </svg>
      @for (node of value().nodes; track node.id) {
        <div
          [attr.data-node]="node.id"
          style="position: absolute; border: 1px solid #333; background: #fff"
          [style.left.px]="node.x"
          [style.top.px]="node.y"
        >
          <button type="button" (click)="select(node.id)">{{ node.label }}</button>
          @if (child(node.slot); as content) {
            <a2ui-component-host [componentKey]="content" [surfaceId]="surfaceId()" />
          }
        </div>
      }
    </div>
  `,
})
export class A2uiFlow extends CatalogComponent<typeof FlowApi> {
  /** What the agent sends is untrusted: the same validator, the same refusal. */
  protected readonly value = computed<Values>(() => {
    const checked = validate(values, { nodes: this.props().nodes?.value(), edges: this.props().edges?.value() });
    return checked.ok ? (checked.value as Values) : { nodes: [], edges: [] };
  });

  protected at(id: string): { x: number; y: number } {
    const node = this.value().nodes.find((n) => n.id === id);
    return { x: (node?.x ?? 0) + 30, y: (node?.y ?? 0) + 10 };
  }

  protected child(id: string | undefined): Child | undefined {
    return this.props()
      .children?.value()
      ?.find((entry) => entry.id === id);
  }

  protected select(id: string): void {
    // The action's context is fixed by the agent, so the clicked node travels through the data model.
    this.props().selected?.onUpdate(id);
    const action = this.props().onSelect?.value() as unknown;
    if (typeof action === 'function') (action as () => void)();
  }
}

export const createCatalog = () =>
  new BasicCatalogBase({ id: CATALOG_ID, extraComponents: [createComponentImplementation(FlowApi, A2uiFlow)] });
