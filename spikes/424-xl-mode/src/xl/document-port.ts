import { XlDocument, type Answer, type Command } from './xl-document';

/** The way to the document. The answers come in the order of the commands. */
export interface DocumentPort {
  send(command: Command): Promise<Answer>;
  close(): void;
}

/** The document in a worker. */
export function workerPort(): DocumentPort {
  const worker = new Worker(new URL('./document.worker', import.meta.url), { type: 'module' });
  const waiting = new Map<number, (answer: Answer) => void>();
  let last = 0;
  worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; answer: Answer }>) => {
    waiting.get(data.id)?.(data.answer);
    waiting.delete(data.id);
  });
  return {
    send: (command) =>
      new Promise((done) => {
        const id = ++last;
        waiting.set(id, done);
        worker.postMessage({ id, command }, command.do === 'load' ? [command.text.buffer] : []);
      }),
    close: () => {
      worker.terminate();
    },
  };
}

/** The same document in the page, to see what the worker is good for. */
export function pagePort(): DocumentPort {
  const xl = new XlDocument();
  return {
    send: (command) => Promise.resolve(xl.execute(command)),
    close: () => undefined,
  };
}
