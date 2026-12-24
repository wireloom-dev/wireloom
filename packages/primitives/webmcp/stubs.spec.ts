// What the stubs of WP-196 promise until it replaces them. WP-196 deletes this file.
import { withWebMcp } from './public-api';
import { WebMcpTestingController, provideWebMcpTesting } from '@wireloom/primitives/webmcp/testing';

it('says who builds it', () => {
  expect(() => withWebMcp()).toThrow('Not implemented yet: WP-196.');
  expect(() => provideWebMcpTesting()).toThrow('Not implemented yet: WP-196.');
  expect(WebMcpTestingController).toBeTypeOf('function');
});
