import { Injector, afterRenderEffect, inject } from '@angular/core';
import { FlowEvents, ViewportState } from '../contracts';
import { FLOW_INSTANCE } from '../tokens';

/** Tells `(init)` once per flow, after the first render with a viewport that is ready. Never on the server. */
export function startInit(): void {
  const events = inject(FlowEvents);
  const viewport = inject(ViewportState);
  const injector = inject(Injector);
  const ready = afterRenderEffect(() => {
    if (!viewport.initialized()) return;
    ready.destroy();
    events.emit('init', injector.get(FLOW_INSTANCE));
  });
}
