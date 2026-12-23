// Library code decides nothing from a class name, a data attribute or a selector query. Parts are
// found through the ElementRegistry and the HandleRegistry (docs/standards/quality.md).
const QUERIES = new Set([
  'querySelector',
  'querySelectorAll',
  'closest',
  'matches',
  'getElementById',
  'getElementsByClassName',
  'getElementsByTagName',
  'getElementsByName',
  'getAttribute',
  'hasAttribute',
]);

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: { dom: 'No behaviour from the DOM: "{{name}}". Use the element or handle registry.' },
  },
  create(context) {
    const report = (node, name) => context.report({ node, messageId: 'dom', data: { name } });
    return {
      'CallExpression > MemberExpression.callee'(node) {
        const name = node.property.name;
        if (QUERIES.has(name)) report(node, name);
        if (name === 'contains' && node.object.property?.name === 'classList') report(node, 'classList.contains');
      },
      'MemberExpression[property.name="dataset"]': (node) => report(node, 'dataset'),
    };
  },
};
