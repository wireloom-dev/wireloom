import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlResizeControl,
  WlViewport,
} from '@wireloom/primitives';

/** Nodes inside a node: `parentId` makes the position relative to the parent. */
@Component({
  selector: 'app-declarative-subflows',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlResizeControl, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView>
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer class="front">
          <g
            wlEdge
            tabindex="0"
            id="in"
            source="customer"
            target="shop"
            [class.selected]="order.selected()"
            #order="wlEdge"
          >
            <path [attr.d]="order.path()" />
          </g>
          <g
            wlEdge
            tabindex="0"
            id="out"
            source="shop"
            target="stock"
            [class.selected]="pick.selected()"
            #pick="wlEdge"
          >
            <path [attr.d]="pick.path()" />
          </g>
        </svg>
        <div wlNode tabindex="0" id="customer" [(position)]="customer">
          Customer
          <i wlHandle type="source" position="right"></i>
        </div>
        <div wlNode tabindex="0" id="company" class="area" [(position)]="company" [(width)]="width" [(height)]="height">
          Company
          <b wlResizeControl position="bottom-right" minWidth="320" minHeight="160"></b>
        </div>
        <div wlNode tabindex="0" id="shop" parentId="company" extent="parent" [(position)]="shop">
          Shop
          <i wlHandle type="target" position="left"></i>
          <i wlHandle type="source" position="right"></i>
        </div>
        <div wlNode tabindex="0" id="stock" parentId="company" [(position)]="stock">
          Stock
          <i wlHandle type="target" position="left"></i>
        </div>
      </div>
    </div>
    <output hidden>{{ shop().x }},{{ shop().y }}</output>
  `,
  styles: `
    /* The flow puts a child over its parent, on 1. The edges are over the parent too, and under the children. */
    .sketch .front {
      z-index: 1;
    }
    .sketch .area {
      background: #eef3ff;
    }
    .sketch .area > .wl-resize-control {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 14px;
      height: 14px;
      background: #36c;
      cursor: nwse-resize;
    }
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeSubflows {
  protected readonly customer = signal({ x: 0, y: 80 });
  protected readonly company = signal({ x: 220, y: 0 });
  protected readonly width = signal(380);
  protected readonly height = signal(200);
  protected readonly shop = signal({ x: 30, y: 60 });
  protected readonly stock = signal({ x: 220, y: 120 });
}
