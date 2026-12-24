/*
 * Public API of @wireloom/elements: the flow as a custom element, for pages that are no Angular application.
 */
export { defineWireloomElement } from './lib/define-element';
export type {
  ElementPart,
  HostHandleOptions,
  HostNode,
  HostNodeProps,
  HostNodeTemplate,
  HostNodeTypes,
  InputsOf,
  WireloomElement,
  WireloomElementEventMap,
  WireloomElementOptions,
  WireloomElementProperties,
} from './lib/types';
