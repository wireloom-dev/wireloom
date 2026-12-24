import { generate, importPath, type GenerateOptions } from '../generate';
import type { Context, Rule, Tree } from '../host';
import { render } from '../template';

export function edge(options: GenerateOptions): Rule {
  return (tree: Tree, context: Context) => {
    const names = generate(tree, options, (names) => render('edge/files/edge.ts.template', names));
    context.logger.info(
      `Register it: import { ${names.className} } from '${importPath(names)}' and give the flow ` +
        `[edgeTypes]="{ '${names.name}': ${names.className} }".`,
    );
    return tree;
  };
}
