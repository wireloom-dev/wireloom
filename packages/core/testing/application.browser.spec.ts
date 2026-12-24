// The same tests as under jsdom, where elements have a layout.
import { describeApplication } from './application.test-d';

/*
 * All browser specs share one page. A spec that renders on the server puts the `Node` of the server into it, and
 * then `fixture.debugElement` is null (plan/icr/WP-207-browser-isolation.md).
 */
beforeAll(() => {
  let prototype = Object.getPrototypeOf(document.body) as object;
  while (prototype.constructor.name !== 'Node') prototype = Object.getPrototypeOf(prototype) as object;
  vi.stubGlobal('Node', prototype.constructor);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describeApplication();
