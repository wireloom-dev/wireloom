import { A2UI_RENDERER_CONFIG, A2uiRendererService, provideMarkdownRenderer } from '@a2ui/angular';
import { renderMarkdown } from '@a2ui/markdown-it';
import { Injectable, inject, signal, type Provider } from '@angular/core';
import { flowCatalog, type FlowCatalogOptions } from '@wireloom/plugins/a2ui';

/*
 * An agent without a model and without a network: it sends the messages of a script. An application gets them from its
 * own agent, over whatever transport it has, and gives them to the renderer in the same way.
 */

/** What the user did, as the agent gets it. */
export interface UserAction {
  readonly name: string;
  readonly context: Readonly<Record<string, unknown>>;
}

/** The id of the one surface of each page. */
export const surfaceId = 'answer';

/** Keeps what the user has done last. Apart from the agent, because the renderer needs it before there is an agent. */
@Injectable()
class Actions {
  readonly last = signal<UserAction | undefined>(undefined);
  answer: (action: UserAction) => void = () => undefined;

  readonly handle = ({ name, context }: UserAction): void => {
    this.last.set({ name, context });
    this.answer({ name, context });
  };
}

/** The agent of a page. */
@Injectable()
export class ScriptedAgent {
  private readonly renderer = inject(A2uiRendererService);
  private readonly actions = inject(Actions);

  /** What the user has done last. */
  readonly heard = this.actions.last.asReadonly();

  /** Says what the agent does when it hears of the user. */
  onAction(answer: (action: UserAction) => void): void {
    this.actions.answer = answer;
  }

  /** Sends a surface: the components, of which the one with the id `root` is the outermost, and their data. */
  answer(components: readonly object[], dataModel: object): void {
    const catalogId = flowCatalog().id;
    this.renderer.processMessages([{ version: '1.0', createSurface: { surfaceId, catalogId, components, dataModel } }]);
  }

  /** Changes the data at a path. */
  update(path: string, value: unknown): void {
    this.renderer.processMessages([{ version: '1.0', updateDataModel: { surfaceId, path, value } }]);
  }

  /** Changes the data piece by piece, as a model writes. */
  async stream(changes: Iterable<readonly [path: string, value: unknown]>, pause = 150): Promise<void> {
    for (const [path, value] of changes) {
      await new Promise((resolve) => setTimeout(resolve, pause));
      this.update(path, value);
    }
  }
}

/**
 * The renderer of A2UI with a catalog that has `Flow`, and the agent. An application calls `provideA2UI()` once, where
 * it bootstraps; here each page has a renderer of its own.
 */
export const provideScriptedAgent = (options?: FlowCatalogOptions): Provider[] => [
  Actions,
  {
    provide: A2UI_RENDERER_CONFIG,
    useFactory: () => ({ catalogs: [flowCatalog(options)], actionHandler: inject(Actions).handle }),
  },
  A2uiRendererService,
  provideMarkdownRenderer(renderMarkdown),
  ScriptedAgent,
];
