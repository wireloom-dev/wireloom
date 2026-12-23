// Browser globals appear only in code the server never runs: a render hook, an event listener, or
// behind an explicit platform check (docs/standards/quality.md). Code "reached only from those"
// cannot be decided statically and needs a suppression with its reason.
const GLOBALS = new Set([
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'matchMedia',
]);
const HOOKS = new Set(['afterNextRender', 'afterEveryRender', 'afterRenderEffect', 'addEventListener']);
const GUARD = /isPlatformBrowser|isBrowser/;

function fenced(node, sourceCode) {
  for (let current = node; current.parent; current = current.parent) {
    const parent = current.parent;
    if (parent.type === 'CallExpression' && current !== parent.callee) {
      const callee = parent.callee;
      if (HOOKS.has(callee.name ?? callee.property?.name)) return true;
    }
    if (parent.type === 'IfStatement' && current === parent.consequent && GUARD.test(sourceCode.getText(parent.test))) {
      return true;
    }
  }
  return false;
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      global:
        '"{{name}}" does not exist on the server: use it in a render hook, an event listener or a platform guard.',
    },
  },
  create(context) {
    return {
      'Program:exit'(program) {
        const globalScope = context.sourceCode.getScope(program);
        const scope = globalScope.upper ?? globalScope;
        const declared = [...scope.set.values()]
          .filter((variable) => variable.defs.length === 0)
          .flatMap((variable) => variable.references);
        for (const reference of new Set([...scope.through, ...declared])) {
          const identifier = reference.identifier;
          if (!GLOBALS.has(identifier.name) || reference.isTypeReference) continue;
          if (identifier.parent?.type?.startsWith('TS')) continue;
          if (!fenced(identifier, context.sourceCode)) {
            context.report({ node: identifier, messageId: 'global', data: { name: identifier.name } });
          }
        }
      },
    };
  },
};
