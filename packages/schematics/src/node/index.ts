import { generate, importPath, type GenerateOptions } from '../generate';
import type { Context, Rule, Tree } from '../host';
import { render } from '../template';

export function node(options: GenerateOptions): Rule {
  return (tree: Tree, context: Context) => {
    const names = generate(tree, options, (names) => render('node/files/node.ts.template', names));
    context.logger.info(
      `Register it: import { ${names.className} } from '${importPath(names)}' and give the flow ` +
        `[nodeTypes]="{ '${names.name}': ${names.className} }".`,
    );
    return tree;
  };
}
