import { computed, inject, signal } from '@angular/core';
import type { Dimensions, XYPosition } from '@wireloom/kernel';
import { FlowOptions, ViewportState, type ViewportMovement, type ViewportSource } from '../../contracts';
import type { Unregister } from '../../types';
import { noop } from '../../utils/noop';
import { notImplemented } from '../../utils/not-implemented';

/** Stub of WP-103: the viewport of the application or the default one. */
export class DefaultViewportState extends ViewportState {
  private readonly defaultViewport = inject(FlowOptions).get('defaultViewport');
  private readonly source = signal<ViewportSource | null>(null);

  override readonly viewport = computed(() => this.source()?.value() ?? this.defaultViewport());
  override readonly size = signal<Dimensions>({ width: 0, height: 0 }).asReadonly();
  override readonly initialized = signal(false).asReadonly();

  override setViewport(): Promise<boolean> {
    return notImplemented('WP-103');
  }
  override zoomBy(): Promise<boolean> {
    return notImplemented('WP-103');
  }
  override zoomTo(): Promise<boolean> {
    return notImplemented('WP-103');
  }
  override setCenter(): Promise<boolean> {
    return notImplemented('WP-103');
  }
  override fitBounds(): Promise<boolean> {
    return notImplemented('WP-103');
  }
  override panBy(): XYPosition {
    return notImplemented('WP-103');
  }
  override beginMovement(): ViewportMovement {
    return notImplemented('WP-103');
  }
  override stop(): void {
    notImplemented('WP-103');
  }
  override screenToFlowPosition(): XYPosition {
    return notImplemented('WP-103');
  }
  override flowToScreenPosition(): XYPosition {
    return notImplemented('WP-103');
  }
  override setSize(): void {
    notImplemented('WP-103');
  }
  override markInitialized(): void {
    notImplemented('WP-103');
  }
  override attachElement(): Unregister {
    return noop;
  }
  override connect(source: ViewportSource): Unregister {
    this.source.set(source);
    return () => {
      this.source.set(null);
    };
  }
}
