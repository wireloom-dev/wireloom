import { generate, importPath, type GenerateOptions } from '../generate';
import type { Context, Rule, Tree } from '../host';
import { render } from '../template';

/** A gesture with the name of a built-in one replaces it, which a skeleton must not do by accident. */
const BUILT_IN = (
  'pinch reconnect resize connect marquee click-connect selection-drag node-drag ' +
  'minimap-pan pane-pan wheel-pan wheel-zoom minimap-zoom double-click-zoom'
).split(' ');

export function gesture(options: GenerateOptions): Rule {
  return (tree: Tree, context: Context) => {
    const names = generate(tree, options, (names) => render('gesture/files/gesture.ts.template', names));
    if (BUILT_IN.includes(names.name)) {
      throw new Error(`"${names.name}" is a gesture of the library, which yours would replace. Pick another name.`);
    }
    context.logger.info(
      `Register it: import { ${names.className} } from '${importPath(names)}', and provideFlowGesture from ` +
        `'@wireloom/core', in the providers of the component with the flow.`,
    );
    return tree;
  };
}
