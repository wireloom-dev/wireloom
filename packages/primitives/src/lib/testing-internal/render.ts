import type { Provider, Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

/** What {@link render} returns. */
export interface Rendered<Component> {
  /** The fixture. */
  readonly fixture: ComponentFixture<Component>;
  /** The component. */
  readonly component: Component;
  /** The element of the component. */
  readonly host: HTMLElement;
  /** The one element that matches; an error when there is none. */
  readonly element: (selector: string) => HTMLElement;
}

/** Renders a component and waits until nothing changes any more. */
export async function render<Component>(
  component: Type<Component>,
  providers: readonly Provider[] = [],
): Promise<Rendered<Component>> {
  TestBed.configureTestingModule({ providers: [...providers] });
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    component: fixture.componentInstance,
    host,
    element: (selector) => {
      const element = host.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Nothing matches "${selector}" in ${host.innerHTML}`);
      return element;
    },
  };
}
