import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';

// The test knows the origin, and an application writes it down.
const exposedTo = new URL(location.href).searchParams.getAll('to');

/** A flow whose tools the origins in the address may call. */
@Component({
  selector: 'app-exposed',
  imports: [Wireloom],
  providers: [provideWireloom(withAgentTools({ expose: ['graph.addNodes'] }), withWebMcp({ exposedTo }))],
  template: `<wire-loom [(nodes)]="nodes" />`,
})
export default class Exposed {
  protected readonly nodes = signal<Node[]>([]);
}
