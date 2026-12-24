import { Component, signal } from '@angular/core';
import { Wireloom, provideFlowCommand, provideWireloom, withKeymap, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { WlContextMenu, WlMenu, WlMenuItem } from '@wireloom/plugins/context-menu';
import { addHere, duplicate, remove } from './task-commands';

/**
 * A context menu for nodes, edges, the pane and the selection. Each entry is a command: it is disabled while the
 * command cannot run, shows the key bound to it, and gets what was right-clicked. A right click selects nothing.
 * From the keyboard, focus a node or an edge and press Shift+F10 or the context menu key.
 */
@Component({
  selector: 'app-context-menu',
  imports: [Controls, MiniMap, WlContextMenu, WlMenu, WlMenuItem, Wireloom],
  providers: [
    provideWireloom(withKeymap({ d: 'tasks.duplicate', 'Mod+a': 'selection.selectAll' })),
    provideFlowCommand(duplicate),
    provideFlowCommand(remove),
    provideFlowCommand(addHere),
  ],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [wlContextMenu]="{ node: nodeMenu, edge: edgeMenu, selection: nodeMenu, pane: paneMenu }"
    >
      <wl-controls />
      <wl-minimap />
    </wire-loom>

    <ng-template #nodeMenu>
      <div wlMenu #menu="wlMenu" class="menu" [attr.aria-label]="menu.target().kind === 'node' ? 'Step' : 'Selection'">
        <button wlMenuItem="tasks.duplicate">Duplicate</button>
        <button wlMenuItem="viewport.fitView" [wlMenuInput]="{ nodeIds: menu.target().nodes }">Zoom to</button>
        <div role="separator"></div>
        <button wlMenuItem="tasks.remove">Delete</button>
      </div>
    </ng-template>

    <ng-template #edgeMenu>
      <div wlMenu class="menu" aria-label="Connection">
        <button wlMenuItem="tasks.remove">Delete</button>
      </div>
    </ng-template>

    <ng-template #paneMenu>
      <div wlMenu class="menu" aria-label="Canvas">
        <button wlMenuItem="tasks.add">Add a step here</button>
        <button wlMenuItem="selection.selectAll">Select all</button>
        <button wlMenuItem="viewport.fitView">Fit view</button>
      </div>
    </ng-template>
  `,
  styles: `
    .menu {
      display: flex;
      flex-direction: column;
      min-width: 12rem;
      padding: 4px;
      border: 1px solid #8a8a8a;
      border-radius: 6px;
      background: #fff;
      color: #111;
      font:
        14px system-ui,
        sans-serif;
      box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
    }
    .menu button {
      display: flex;
      justify-content: space-between;
      gap: 2rem;
      padding: 6px 10px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
    }
    .menu button:focus-visible,
    .menu button:hover {
      background: #dbeafe;
    }
    .menu button[aria-disabled='true'] {
      color: #6b6b6b;
    }
    .menu kbd {
      font: inherit;
      color: #555;
    }
    .menu [role='separator'] {
      margin: 4px 0;
      border-top: 1px solid #ccc;
    }
  `,
})
export default class ContextMenu {
  protected readonly nodes = signal<Node[]>(
    ['Plan', 'Build', 'Ship'].map((label, index) => ({
      id: label.toLowerCase(),
      data: { label },
      position: { x: index * 220, y: index * 90 },
    })),
  );
  protected readonly edges = signal<Edge[]>([
    { id: 'plan-build', source: 'plan', target: 'build' },
    { id: 'build-ship', source: 'build', target: 'ship' },
  ]);
}
