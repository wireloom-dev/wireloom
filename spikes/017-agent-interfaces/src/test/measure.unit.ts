// The size of what an agent reads. No model tokenizer is installed: `floor` counts the pieces the
// cl100k/o200k pre-tokenizer splits text into. Each piece is at least one token, so it is a lower bound.
import type { FlowDoc } from '../flow/store';
import { describeFlow, type DescribeOptions } from '../tools/describe';

const PIECE =
  /'(?:s|t|re|ve|m|ll|d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}|\s*[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;
const WORDS = ['Review order', 'Send invoice', 'Check stock', 'Ship parcel', 'Notify customer'];

function graph(size: number): FlowDoc {
  const nodes = Array.from({ length: size }, (_, i) => ({
    id: `node-${i}`,
    position: { x: (i % 10) * 180, y: Math.floor(i / 10) * 120 },
    data: { label: `${WORDS[i % WORDS.length]} ${i}` },
  }));
  const edges = Array.from({ length: size - 1 }, (_, i) => ({
    id: `e${i}`,
    source: `node-${i}`,
    target: `node-${i + 1}`,
  }));
  for (let i = 0; i + 7 < size; i += 5) edges.push({ id: `x${i}`, source: `node-${i}`, target: `node-${i + 7}` });
  return { nodes, edges, viewport: { x: 0, y: 0, zoom: 1 } };
}

it('measures the description at 10, 100 and 1,000 nodes', () => {
  const rows: Record<string, unknown>[] = [];
  for (const size of [10, 100, 1000]) {
    const doc = graph(size);
    const all: DescribeOptions = { limit: size, maxChars: Infinity };
    const variants: [string, string][] = [
      ['JSON of the whole document', JSON.stringify(doc)],
      ['compact, everything', describeFlow(doc, all).text],
      ['compact, default page (20)', describeFlow(doc).text],
      ['compact, page of 200', describeFlow(doc, { limit: 200 }).text],
      ['compact, search "Ship"', describeFlow(doc, { search: 'Ship' }).text],
      ['compact, around one node', describeFlow(doc, { around: 'node-5' }).text],
    ];
    for (const [format, text] of variants) {
      const chars = text.length;
      rows.push({ nodes: size, edges: doc.edges.length, format, chars, floor: text.match(PIECE)?.length });
    }
  }
  process.stdout.write(rows.map((row) => Object.values(row).join(' | ')).join('\n') + '\n');
  expect(describeFlow(graph(1000), { limit: 200 }).text.length).toBeLessThanOrEqual(16_000);
  expect(describeFlow(graph(1000), { limit: 1000, maxChars: 1500 }).text.length).toBeLessThanOrEqual(1500);
});
