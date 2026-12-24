import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import type { FlowRuntime, KeyBinding } from '@wireloom/primitives';
import { look } from './look';

const keysOf = ({ keyCode, when }: KeyBinding): string =>
  `${typeof keyCode === 'string' ? keyCode : keyCode.join(', ')}${when ? ' (sometimes)' : ''}`;

/**
 * Every command with its keys, and the keys that are bound to something else.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-commands',
  encapsulation: ViewEncapsulation.None,
  template: `<table [style]="look.table" aria-label="Commands">
    <thead>
      <tr>
        <th scope="col" [style]="look.head">Command</th>
        <th scope="col" [style]="look.head">Keys</th>
        <th scope="col" [style]="look.head">Can run</th>
      </tr>
    </thead>
    <tbody>
      @for (row of rows(); track $index) {
        <tr>
          <th scope="row" [style]="look.cell">
            {{ row.id }}
            @if (row.title) {
              <span [style]="look.second">{{ row.title }}</span>
            }
          </th>
          <td [style]="look.cell">{{ row.keys.join(', ') || 'none' }}</td>
          <td [style]="look.cell">{{ row.canRun === null ? 'no command' : row.canRun() ? 'yes' : 'no' }}</td>
        </tr>
      }
    </tbody>
  </table>`,
})
export class CommandsTab {
  readonly runtime = input.required<FlowRuntime>();

  protected readonly look = look;
  protected readonly rows = computed(() => {
    const { commands, keymap } = this.runtime();
    const bindings = keymap.bindings();
    const list = commands.list();
    const known = new Set(list.map(({ id }) => id));
    const keysFor = (id: string): string[] => bindings.filter(({ command }) => command === id).map(keysOf);
    // A key that is held, such as the one of the selection, or a command that is not there.
    const others = new Set(bindings.map(({ command }) => command).filter((id) => !known.has(id)));
    return [
      ...list.map(({ id, title }) => ({ id, title, keys: keysFor(id), canRun: commands.canExecute(id) })),
      ...[...others].map((id) => ({ id, title: undefined, keys: keysFor(id), canRun: null })),
    ];
  });
}
