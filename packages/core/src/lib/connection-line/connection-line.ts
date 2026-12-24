import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import {
  createMarkerIds,
  describeMarker,
  getMarkerId,
  type ConnectionInProgress,
  type EdgeMarkerType,
} from '@wireloom/kernel';
import { FLOW_ID, FlowOptions, ViewportState, WlConnectionLine } from '@wireloom/primitives';
import { toCssDeclarations } from '../edges/edge-inputs';
import { ConnectionLineRegistry } from '../types/connection-line-registry';
import type { ConnectionLineProps } from './connection-line-template';
import { ConnectionLineView, type ConnectionLineSignals } from './connection-line-view';

/*
 * The elements and classes are those of packages/react/src/components/ConnectionLine/index.tsx of xyflow at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0. The class and the markers of the line are options of Vue Flow.
 */

/** The line shown while the user makes a connection. The shell renders it while there is one. */
@Component({
  selector: 'svg[wlKitConnectionLine]',
  imports: [ConnectionLineView],
  templateUrl: './connection-line.html',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlConnectionLine],
  host: {
    class: 'angular-flow__connectionline angular-flow__container',
    '[attr.width]': 'size().width',
    '[attr.height]': 'size().height',
    '[style]': 'containerStyle()',
  },
})
export class ConnectionLine {
  private readonly line = inject(WlConnectionLine);
  private readonly flowId = inject(FLOW_ID);
  private readonly options = inject(FlowOptions);
  private readonly nodesConnectable = this.options.get('nodesConnectable');
  private readonly type = this.options.get('connectionLineType');
  private readonly lineStyle = this.options.get('connectionLineStyle');
  private readonly lineContainerStyle = this.options.get('connectionLineContainerStyle');
  private readonly start = this.options.get('connectionLineMarkerStart');
  private readonly end = this.options.get('connectionLineMarkerEnd');
  private readonly markerColor = this.options.get('defaultMarkerColor');
  /** Not the prefix of the edges, so that no id is there twice. */
  private readonly idPrefix = computed(() => `${this.flowId()}__connectionline`);

  protected readonly size = inject(ViewportState).size;
  protected readonly containerStyle = computed(() => toCssDeclarations(this.lineContainerStyle()));
  /** Upstream draws no line in a flow whose nodes are not connectable, also from a handle that is. */
  protected readonly shown = computed(() => this.line.inProgress() && this.nodesConnectable());
  protected readonly status = computed((): ConnectionLineProps['connectionStatus'] => {
    const { isValid } = this.line.connection();
    return isValid === null ? null : isValid ? 'valid' : 'invalid';
  });
  protected readonly path = this.line.path;
  protected readonly style = computed(() => toCssDeclarations(this.lineStyle()));
  protected readonly lineClass = this.options.get('connectionLineClass');
  protected readonly markerStart = computed(() => this.urlOf(this.start()));
  protected readonly markerEnd = computed(() => this.urlOf(this.end()));

  /** What the markers look like. A marker given by name is defined by the application. */
  protected readonly markers = computed(() => {
    // One edge with the two markers of the line.
    const [markerStart, markerEnd] = [this.start(), this.end()];
    const line = {
      ...{ id: '', source: '', target: '' },
      ...(markerStart && { markerStart }),
      ...(markerEnd && { markerEnd }),
    };
    return createMarkerIds([line], { id: this.idPrefix(), defaultColor: this.markerColor() }).flatMap((marker) => {
      const shape = describeMarker(marker);
      if (!shape) return [];
      const outline = shape.points.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ');
      return [{ ...shape, id: marker.id, type: marker.type, outline }];
    });
  });

  /** For the view, which is there only while a connection is made. */
  private readonly current = computed(() => this.line.connection() as ConnectionInProgress);

  /** The template or the component of the application. */
  protected readonly view = inject(ConnectionLineRegistry).view;
  protected readonly props: ConnectionLineSignals = {
    connection: this.current,
    path: this.path,
    connectionLineType: this.type,
    connectionLineStyle: this.lineStyle,
    connectionStatus: this.status,
    fromX: computed(() => this.current().from.x),
    fromY: computed(() => this.current().from.y),
    toX: computed(() => this.current().to.x),
    toY: computed(() => this.current().to.y),
  };

  private urlOf(marker: EdgeMarkerType | undefined): string | null {
    return marker ? `url('#${getMarkerId(marker, this.idPrefix())}')` : null;
  }
}
