import type { StorageAdapter } from '@wireloom/plugins/persistence';

const address = (key: string) => `/api/diagrams/${encodeURIComponent(key)}`;

async function ask(key: string, request?: RequestInit): Promise<Response> {
  const response = await fetch(address(key), request);
  // What throws here is in `error()` of the flow.
  if (!response.ok && response.status !== 404) throw new Error(`The server says ${String(response.status)}.`);
  return response;
}

/** Keeps the diagrams on your server. */
export const serverAdapter: StorageAdapter = {
  load: async (key) => {
    const response = await ask(key);
    return response.status === 404 ? undefined : ((await response.json()) as unknown);
  },
  save: async (key, snapshot) => {
    const body = JSON.stringify(snapshot);
    // `keepalive` lets the browser finish it when the page is closed, up to 64 KB.
    await ask(key, { method: 'PUT', body, keepalive: body.length < 60_000 });
  },
  remove: async (key) => {
    await ask(key, { method: 'DELETE' });
  },
};
