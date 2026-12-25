import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Code } from '../code';
import { SiteFooter } from '../shell/site-footer';
import { SiteHeader } from '../shell/site-header';
import { FirstHtml } from './first-html';
import { Heavy } from './heavy';
import { Loom } from './loom';
import { Net } from './net';
import { Sampler } from './sampler';
import { Weaving } from './weaving';

const AS_DATA = `readonly nodes = signal<Node[]>([
  { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
  { id: 'b', position: { x: 220, y: 80 }, data: { label: 'World' } },
]);
readonly edges = signal<Edge[]>([
  { id: 'a-b', source: 'a', target: 'b' },
]);

// template
<wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
  <wl-background />
  <wl-controls />
</wire-loom>`;

const AS_TEMPLATE = `<div wlFlow fitView>
  <div wlPane></div>
  <div wlViewport>
    @for (task of tasks(); track task.id) {
      <article wlNode [id]="task.id" [position]="task.position">
        {{ task.title }}
        <i wlHandle type="source" position="right"></i>
      </article>
    }
  </div>
</div>`;

/** The first page: a loom that works, and below it what the library does, each time by doing it. */
@Component({
  selector: 'app-home',
  imports: [Code, FirstHtml, Heavy, Loom, Net, Sampler, SiteFooter, SiteHeader],
  providers: [Weaving],
  template: `
    <app-site-header />
    <main id="content">
      <section class="hero">
        <div class="words">
          <h1>Weave node editors in Angular</h1>
          <p>
            Wireloom gives you nodes, handles and edges as signals, on an engine written for Angular 22. This loom is
            one of its flows: pull threads from the bobbins, change the draft, dye the yarn.
          </p>
          <p class="actions">
            <a class="action" href="guides/getting-started">Get started</a>
            <a class="action second" href="examples">See the examples</a>
          </p>
        </div>
        <app-loom />
      </section>
      <div
        class="bolt"
        aria-hidden="true"
        [style.background-image]="weaving.cloth()?.image ?? 'none'"
        [style.background-size.px]="(weaving.cloth()?.width ?? 0) * 2.5"
      ></div>

      <section class="pull">
        <div class="words">
          <h2>Pull one knot. Only its cords follow.</h2>
          <p>
            Every node and edge is a signal of its own. Whatever is calculated again takes dye here, so you can see how
            little that is.
          </p>
        </div>
        @defer (on viewport) {
          <app-net />
        } @placeholder {
          <div class="net-flow"></div>
        }
      </section>

      <section class="ways">
        <h2>Write it as data, or draw it in your template</h2>
        <div class="pair">
          <div>
            <h3>Arrays you own</h3>
            <p>
              The shape React Flow users know. The flow writes each change back into your signals.
              <a href="guides/from-react-flow">Coming from React Flow</a>
            </p>
            <app-code [text]="data" />
          </div>
          <div>
            <h3>Elements you own</h3>
            <p>
              Directives on your markup, with your CSS and no look of ours.
              <a href="guides/authoring-modes">How to choose</a>
            </p>
            <app-code [text]="template" language="html" />
          </div>
        </div>
      </section>

      <section class="book">
        <div class="words">
          <h2>The sample book</h2>
          <p>These are running examples, not pictures. Drag things about.</p>
        </div>
        @defer (on viewport) {
          <app-sampler />
        } @placeholder {
          <div class="stage-space"></div>
        }
        <p class="more"><a href="examples">All examples</a></p>
      </section>

      <section class="heavy">
        <div class="words">
          <h2>Five thousand threads, still loose</h2>
          <p>
            For large graphs, two optional packages take over the hard parts. <strong>WebGL</strong> draws the edges on
            the graphics card, and <strong>WebAssembly</strong> calculates the layout in a worker. A browser that
            has neither draws the same flow on a canvas and calculates in JavaScript.
          </p>
          <p>
            <a href="guides/plugins-renderer-webgl">Edges with WebGL</a>
            <a href="guides/plugins-compute">Layout in WebAssembly</a>
          </p>
        </div>
        @defer (on viewport) {
          <app-heavy />
        } @placeholder {
          <div class="heavy-flow"></div>
        }
      </section>

      <section class="server">
        <div class="words">
          <h2>Drawn before the script arrives</h2>
          <p>
            The server renders nodes, edge paths and the fitted view; the browser takes them over without drawing them
            again. This page is a file made that way.
            <a href="guides/ssr-and-hydration">How it works</a>
          </p>
        </div>
        <app-first-html />
      </section>

      <section class="start">
        <!-- The warp of the cloth below, gathered at the command. -->
        <svg class="warp" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
          <linearGradient id="warp-light" x1="0" y1="1" x2="0" y2="0" gradientUnits="objectBoundingBox">
            <stop offset="0" stop-color="#ffb84d" stop-opacity="0.75" />
            <stop offset="0.55" stop-color="#ff6b4f" stop-opacity="0.35" />
            <stop offset="1" stop-color="#ff8db1" stop-opacity="0" />
          </linearGradient>
          @for (line of warp; track line) {
            <path [attr.d]="line" />
          }
        </svg>
        <h2>Put it on your loom</h2>
        <app-code text="ng add @wireloom/core@next" language="sh" />
        <p>
          For Angular 22.2 and later, zoneless. This is the release candidate of 1.0.0; until 1.0.0 is out, every package
          needs the <code>&#64;next</code>.
        </p>
        <p class="actions"><a class="action" href="guides/getting-started">Write a first flow</a></p>
      </section>
    </main>
    <app-site-footer />
  `,
})
export class Home {
  protected readonly weaving = inject(Weaving);
  protected readonly data = AS_DATA;
  protected readonly template = AS_TEMPLATE;

  protected readonly warp = Array.from({ length: 49 }, (_, index) => {
    const foot = (index / 48) * 1000;
    const head = 500 + (index - 24) * 7;
    return `M${foot.toFixed(1)} 400C${foot.toFixed(1)} 230 ${head.toFixed(1)} 210 ${head.toFixed(1)} 0`;
  });

  constructor() {
    inject(Title).setTitle('Wireloom: node editors for Angular');
  }
}
