import { Component, computed } from '@angular/core';
import { injectEdgeContext, injectNode, type EdgeEndpoints } from '@wireloom/core';

/** A thread hangs: the longer the way, the lower it sags between its two ends. */
export function hang({ sourceX, sourceY, targetX, targetY, sourcePosition }: EdgeEndpoints): string {
  const upright = sourcePosition === 'top' || sourcePosition === 'bottom';
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const away = Math.hypot(dx, dy);
  const reach = Math.max(8, away * 0.38);
  const sag = Math.min(16, away * 0.12) + Math.abs(dx) * 0.16;
  const [a, b] = upright
    ? [`${String(sourceX)} ${String(sourceY - reach)}`, `${String(targetX)} ${String(targetY + reach)}`]
    : [`${String(sourceX + reach)} ${String(sourceY + sag)}`, `${String(targetX - reach)} ${String(targetY + sag)}`];
  return `M${String(sourceX)} ${String(sourceY)}C${a} ${b} ${String(targetX)} ${String(targetY)}`;
}

/** An edge as lit two-ply yarn, in the color of the bobbin it comes from. A light runs along it to the cloth. */
@Component({
  selector: 'g[appThreadEdge]',
  template: `
    <svg:path class="thread-glow far" [attr.d]="path()" [style.stroke]="color()" />
    <svg:path class="thread-glow" [attr.d]="path()" [style.stroke]="color()" />
    <svg:path class="thread-gap" [attr.d]="path()" />
    <svg:path class="thread-yarn" [attr.d]="path()" [style.stroke]="color()" />
    <svg:path class="thread-twist" [attr.d]="path()" />
    <svg:path class="thread-light" pathLength="100" [attr.d]="path()" />
    <svg:path class="thread-grip" [attr.d]="path()" />
  `,
  host: { class: 'thread', '[class.selected]': 'edge.selected()' },
})
export class ThreadEdge {
  protected readonly edge = injectEdgeContext();
  private readonly source = injectNode(this.edge.source);

  protected readonly path = computed(() => hang(this.edge.endpoints()));
  protected readonly color = computed(() => {
    const color = this.source()?.data['color'];
    return typeof color === 'string' ? color : null;
  });
}
