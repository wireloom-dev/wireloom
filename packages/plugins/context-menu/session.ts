import { InjectionToken } from '@angular/core';
import type { XYPosition } from '@wireloom/primitives';
import type { Box } from './place';
import type { ContextMenuTarget } from './types';

/** One open menu: what `wlContextMenu` found out when it was asked for, and what the menu may ask of it. */
export interface MenuSession {
  readonly target: ContextMenuTarget;
  /** The point of the browser window the menu was asked for at. */
  readonly point: XYPosition;
  /** The rectangle of the flow in the browser window; without a size when it is not known. */
  readonly bounds: Box;
  /** The writing direction of the page around the flow. */
  readonly direction: 'ltr' | 'rtl';
  /**
   * Closes the menu.
   *
   * @param restore - whether the focus goes back, if it is still in the menu
   */
  close(restore: boolean): void;
  /** Tells the session which element is the menu, to know whether the focus is in it. */
  attach(element: HTMLElement): void;
}

export const MENU_SESSION = new InjectionToken<MenuSession>('wlMenuSession');
