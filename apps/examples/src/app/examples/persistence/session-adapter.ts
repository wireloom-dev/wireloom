import type { FlowSnapshot, StorageAdapter } from '@wireloom/plugins/persistence';

/**
 * A storage of your own: `sessionStorage`, which every tab has for itself, with an answer that takes a moment as one
 * from a server does. An application calls its API here.
 */
export class SessionAdapter implements StorageAdapter {
  async load(key: string): Promise<unknown> {
    await this.answer();
    const text = sessionStorage.getItem(key);
    return text === null ? undefined : (JSON.parse(text) as unknown);
  }

  async save(key: string, snapshot: FlowSnapshot): Promise<void> {
    await this.answer();
    sessionStorage.setItem(key, JSON.stringify(snapshot));
  }

  async remove(key: string): Promise<void> {
    await this.answer();
    sessionStorage.removeItem(key);
  }

  private answer(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 100));
  }
}
