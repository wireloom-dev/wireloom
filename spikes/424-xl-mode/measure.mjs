// What a large graph costs, in Chromium on the real GPU and without waiting for the screen. From WP-422 (measure.mjs
// of packages/renderers/webgl/testing at f1fee56).
//   node spikes/424-xl-mode/measure.mjs --build                    builds the page and stops
//   node spikes/424-xl-mode/measure.mjs --out runs.jsonl           measures, one line of JSON for each page
//     --modes library,xl --nodes 1000,5000 --views near,far --scenarios pan,fly,zoom,drag,drag-many,select-one,...
//     --rounds 3 --steps 40 --limit 3000 --query "lod=0.3&measured=false" --slow 4 --profile <directory> --shots <directory>
//     --label <text for the table> --vsync --page <folder of another build>
//     For names in a profile: NG_BUILD_MANGLE=0, `ng build xl --output-path <folder>`, and `--page <folder>`
//   node spikes/424-xl-mode/measure.mjs --table runs.jsonl         the tables of the report
//   node spikes/424-xl-mode/measure.mjs --top <file.cpuprofile>    where the time of a profile goes
/* global window */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const here = import.meta.dirname;
const { values } = parseArgs({
  options: {
    build: { type: 'boolean', default: false },
    table: { type: 'string', multiple: true },
    top: { type: 'string', multiple: true },
    out: { type: 'string' },
    label: { type: 'string', default: '' },
    modes: { type: 'string', default: 'library' },
    nodes: { type: 'string', default: '1000,5000,10000,30000,100000' },
    views: { type: 'string', default: 'near' },
    scenarios: { type: 'string', default: 'pan,fly,zoom,drag,drag-many,select-one,select-all,add-delete' },
    query: { type: 'string', default: '' },
    rounds: { type: 'string', default: '1' },
    steps: { type: 'string', default: '40' },
    limit: { type: 'string', default: '3000' },
    slow: { type: 'string', default: '1' },
    vsync: { type: 'boolean', default: false },
    page: { type: 'string', default: 'dist' },
    profile: { type: 'string' },
    shots: { type: 'string' },
  },
});

if (values.build) {
  const ng = join(here, '../../node_modules/@angular/cli/bin/ng.js');
  process.exit(spawnSync(process.execPath, [ng, 'build', 'xl'], { cwd: here, stdio: 'inherit' }).status ?? 1);
}
if (values.table) {
  const lines = values.table.flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse));
  table(lines);
  process.exit(0);
}
if (values.top) {
  for (const file of values.top) top(file);
  process.exit(0);
}

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  const types = { '.js': 'text/javascript', '.css': 'text/css' };
  readFile(join(resolve(here, values.page), 'browser', path === '/' ? 'index.html' : path)).then(
    (body) => response.setHeader('content-type', types[extname(path)] ?? 'text/html').end(body),
    () => response.writeHead(404).end(),
  );
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

/** Megabytes that belong to a process alone. */
function privateMemory(pid) {
  if (process.platform !== 'win32') return undefined;
  const command = `(Get-Process -Id ${pid}).PrivateMemorySize64`;
  return Number(execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' })) / 2 ** 20;
}

async function measure(mode, nodes, view, round) {
  const browser = await chromium.launch({
    // The browser itself and not the headless shell, which has no GPU.
    channel: 'chromium',
    args: [
      '--use-angle=d3d11',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      // Without it, the time from step to step is what a step costs. With it, it shows which frames are missed.
      ...(values.vsync ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit']),
    ],
  });
  const name = `${mode}-${nodes}-${view}`;
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    page.setDefaultTimeout(300_000);
    page.on('pageerror', (error) => console.error(`${name}: ${error.message}`));
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) console.error(`${name}: ${message.text()}`);
    });
    const query = new URLSearchParams({ mode, nodes, view, ...Object.fromEntries(new URLSearchParams(values.query)) });
    await page.goto(`http://127.0.0.1:${server.address().port}/?${query}`);
    await page.waitForFunction(() => window.measure);
    const protocol = await page.context().newCDPSession(page);
    const processes = await browser.newBrowserCDPSession();
    const memory = async () => {
      await protocol.send('HeapProfiler.collectGarbage');
      const { usedSize } = await protocol.send('Runtime.getHeapUsage');
      const { nodes: elements } = await protocol.send('Memory.getDOMCounters');
      const { processInfo } = await processes.send('SystemInfo.getProcessInfo');
      const of = (type) =>
        Math.max(...processInfo.filter((process) => process.type === type).map(({ id }) => privateMemory(id)));
      return { heap: usedSize / 2 ** 20, elements, renderer: of('renderer'), gpu: of('GPU') };
    };
    const profiled = async (part, work) => {
      if (!values.profile) return work();
      await protocol.send('Profiler.enable');
      await protocol.send('Profiler.setSamplingInterval', { interval: 500 });
      await protocol.send('Profiler.start');
      const result = await work();
      const { profile } = await protocol.send('Profiler.stop');
      mkdirSync(values.profile, { recursive: true });
      writeFileSync(join(values.profile, `${name}-${part}.cpuprofile`), JSON.stringify(profile));
      return result;
    };
    const line = { label: values.label, mode, nodes, view, round, slow: values.slow, browser: browser.version() };
    line.empty = await memory();
    // The main thread only, as many times slower. The GPU stays what it is.
    await protocol.send('Emulation.setCPUThrottlingRate', { rate: Number(values.slow) });
    line.first = await profiled('first', () => page.evaluate(() => window.measure.first()));
    line.memory = await memory();
    line.scenarios = {};
    for (const scenario of values.scenarios.split(',').filter(Boolean)) {
      try {
        await page.evaluate((scenario) => window.measure.warmUp(scenario), scenario);
        line.scenarios[scenario] = await profiled(scenario, () =>
          page.evaluate(
            ([steps, limit]) => window.measure.run(steps, limit),
            [Number(values.steps), Number(values.limit)],
          ),
        );
      } catch (error) {
        console.error(`${name} ${scenario}: ${error.message.split('\n')[0]}`);
      }
      if (values.shots) {
        mkdirSync(values.shots, { recursive: true });
        await page.screenshot({ path: join(values.shots, `${name}-${scenario}.png`) });
      }
      await page.evaluate(() => window.measure.end());
    }
    return line;
  } finally {
    await browser.close();
  }
}

const lines = [];
for (let round = 0; round < Number(values.rounds); round++) {
  for (const nodes of values.nodes.split(',')) {
    for (const view of values.views.split(',')) {
      for (const mode of values.modes.split(',')) {
        try {
          const line = await measure(mode, nodes, view, round);
          lines.push(line);
          if (values.out) appendFileSync(values.out, `${JSON.stringify(line)}\n`);
          const cells = Object.entries(line.scenarios).map(([name, { step }]) => `${name} ${at(step, 0.5).toFixed(1)}`);
          const time = new Date().toTimeString().slice(0, 8);
          console.log(
            `${time} ${mode} ${nodes} ${view} #${round}: first ${line.first.done.toFixed(0)}, ${cells.join(', ')}`,
          );
        } catch (error) {
          console.error(`${mode} ${nodes} ${view} #${round} failed: ${error.message.split('\n')[0]}`);
        }
      }
    }
  }
}
server.close();
table(lines);

function at(numbers, part) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? NaN;
}

/** Median of all steps, and in brackets the lowest and the highest median of a round. */
function table(all) {
  if (all.length === 0) return;
  const groups = Map.groupBy(all, ({ label, mode, nodes, view, slow }) =>
    [label || mode, nodes, view, slow === '1' ? '' : `${slow}x slower`].filter(Boolean).join(' '),
  );
  const names = [...new Set(all.flatMap(({ scenarios }) => Object.keys(scenarios)))];
  const cell = (runs, part) => {
    const present = runs.map((run) => run?.[part] ?? []).filter(({ length }) => length);
    if (!present.length) return '-';
    const medians = present.map((steps) => at(steps, 0.5));
    const round = (value) => (value < 1 ? value.toFixed(2) : value < 20 ? value.toFixed(1) : value.toFixed(0));
    const spread = present.length > 1 ? ` (${round(Math.min(...medians))}-${round(Math.max(...medians))})` : '';
    return `${round(at(present.flat(), 0.5))}${spread} p95 ${round(at(present.flat(), 0.95))}`;
  };
  for (const part of [
    'step',
    'script',
    ...(names.some((name) => all.some((line) => line.scenarios[name]?.gpu?.length)) ? ['gpu'] : []),
  ]) {
    console.log(`\n${part}, ms: median (medians of the rounds) p95`);
    console.log(`| | ${names.join(' | ')} |\n|${'---|'.repeat(names.length + 1)}`);
    for (const [key, runs] of groups)
      console.log(
        `| ${key} | ${names
          .map((name) =>
            cell(
              runs.map(({ scenarios }) => scenarios[name]),
              part,
            ),
          )
          .join(' | ')} |`,
      );
  }
  console.log(`\n| | First shown | Done | Script | Heap MB | DOM nodes | Renderer MB | GPU MB |\n|${'---|'.repeat(8)}`);
  for (const [key, runs] of groups) {
    const first = ['shown', 'done', 'script'].map((part) =>
      at(
        runs.map(({ first }) => first[part]),
        0.5,
      ).toFixed(0),
    );
    const memory = ['heap', 'elements', 'renderer', 'gpu'].map((part) =>
      at(
        runs.map(({ memory, empty }) => memory[part] - empty[part]),
        0.5,
      ).toFixed(0),
    );
    console.log(`| ${[key, ...first, ...memory].join(' | ')} |`);
  }
}

/** The functions with the most time of their own, and the ones with the most below them. */
function top(file) {
  const { nodes, samples, timeDeltas } = JSON.parse(readFileSync(file, 'utf8'));
  const own = new Map();
  samples.forEach((id, index) => own.set(id, (own.get(id) ?? 0) + timeDeltas[index] / 1000));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const selfTime = new Map();
  const totalTime = new Map();
  const title = ({ callFrame: { functionName, url, lineNumber, columnNumber } }) =>
    `${functionName || '(anonymous)'} ${url.split('/').at(-1)}:${lineNumber + 1}:${columnNumber}`;
  const walk = (node, above) => {
    const name = title(node);
    const isNew = !above.has(name);
    if (isNew) above.add(name);
    let total = own.get(node.id) ?? 0;
    selfTime.set(name, (selfTime.get(name) ?? 0) + total);
    for (const child of node.children ?? []) total += walk(byId.get(child), above);
    if (isNew) {
      above.delete(name);
      totalTime.set(name, (totalTime.get(name) ?? 0) + total);
    }
    return total;
  };
  const all = walk(nodes[0], new Set());
  console.log(`\n${file}: ${all.toFixed(0)} ms`);
  for (const [label, times] of [
    ['own', selfTime],
    ['with callees', totalTime],
  ]) {
    console.log(`  ${label}`);
    const sorted = [...times].sort(([, a], [, b]) => b - a).slice(0, label === 'own' ? 22 : 45);
    for (const [name, time] of sorted) console.log(`    ${time.toFixed(0).padStart(6)}  ${name}`);
  }
}
