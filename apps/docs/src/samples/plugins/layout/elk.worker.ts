import 'elkjs/lib/elk-worker.min.js';

interface Answer {
  readonly id: number;
  readonly data?: { readonly children?: readonly { id: string; x: number; y: number }[] };
  readonly error?: unknown;
}

// Optional, for thousands of nodes: ELK answers with the route of every edge too. Nobody reads the routes here, and
// unpacking them takes the page longer than a frame.
const post = self.postMessage.bind(self);
self.postMessage = ({ id, data, error }: Answer) => {
  const children = data?.children?.map(({ id, x, y }) => ({ id, x, y }));
  post(error ? { id, error } : { id, data: children && { children } });
};
