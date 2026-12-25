import { XlDocument, buffersOf, type Command } from './xl-document';

const xl = new XlDocument();

addEventListener('message', ({ data }: MessageEvent<{ id: number; command: Command }>) => {
  const answer = xl.execute(data.command);
  postMessage({ id: data.id, answer }, { transfer: buffersOf(answer) });
});
