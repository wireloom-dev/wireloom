import type { WireloomInstance } from '@wireloom/core';
import { ElementFlow } from './element-flow';
import { propertyNames, propertyOf, type PropertyName } from './property-names';
import { SharedApplication } from './shared-application';
import type { WireloomElementOptions } from './types';

/** Counts the elements of all names, because the ids in a document have to differ. */
let elements = 0;

/**
 * Defines `<wire-loom-element>`: the flow for a page that is no Angular application.
 *
 * All elements of a name share one Angular application, which ends when the last one leaves the page. On the
 * server, and when the name is taken, this does nothing.
 *
 * @param name - the tag
 * @param options - the parts, plugins and features every element of this name has
 *
 * @example
 * ```ts
 * defineWireloomElement();
 * document.body.append(document.createElement('wire-loom-element'));
 * ```
 */
export function defineWireloomElement(name = 'wire-loom-element', options: WireloomElementOptions = {}): void {
  if (typeof customElements === 'undefined' || customElements.get(name)) return;
  customElements.define(name, createElementClass(name, options));
}

/** Not a class of the module: a server that imports it has no `HTMLElement`. */
function createElementClass(name: string, options: WireloomElementOptions): CustomElementConstructor {
  const application = new SharedApplication(options);

  class FlowElement extends HTMLElement {
    static readonly observedAttributes = [...propertyOf.keys()];

    /** Everything there is, behind one name that no property of a host has. */
    readonly wireloom = new ElementFlow(this, `${name}-${String((elements += 1))}`, application, options);

    constructor() {
      super();
      // What the host has set before the element was defined lies on the element and hides the accessors.
      const early = this as unknown as Record<PropertyName, unknown>;
      for (const property of propertyNames) {
        if (!Object.hasOwn(this, property)) continue;
        const value = early[property];
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- the names are a constant list
        delete early[property];
        early[property] = value;
      }
    }

    get instance(): WireloomInstance | undefined {
      return this.wireloom.instance;
    }

    connectedCallback(): void {
      void this.wireloom.enter();
    }

    /** An element that is moved leaves and comes back in one go, and keeps its flow. */
    disconnectedCallback(): void {
      queueMicrotask(() => {
        if (!this.isConnected) this.wireloom.leave();
      });
    }

    /** With this one, `moveBefore()` calls neither of the two above. */
    // eslint-disable-next-line @typescript-eslint/no-empty-function -- being there is what it is for
    connectedMoveCallback(): void {}

    attributeChangedCallback(attribute: string, _: string | null, value: string | null): void {
      const property = propertyOf.get(attribute);
      if (property) this.wireloom.set(property, value ?? undefined);
    }
  }

  for (const property of propertyNames) {
    Object.defineProperty(FlowElement.prototype, property, {
      configurable: true,
      enumerable: true,
      get(this: FlowElement) {
        return this.wireloom.get(property);
      },
      set(this: FlowElement, value: unknown) {
        this.wireloom.set(property, value);
      },
    });
  }
  return FlowElement;
}
