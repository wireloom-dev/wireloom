// The stylesheet rules of the workspace: `stylelint -c tools/styles/stylelint.config.mjs "packages/*/styles/**/*.css"`.

/** A kit selector starts with `.angular-flow`, or is one of these exceptions. */
const KIT_EXCEPTIONS = [
  // The page forces a colour scheme on the flows below it.
  String.raw`\[data-theme=['"](?:dark|light)['"]\] \.angular-flow`,
  String.raw`\.(?:dark|light) \.angular-flow`,
  // Upstream raises the specificity of the connection line over the rules of the edge layer.
  String.raw`svg\.angular-flow__connectionline`,
  // The brand accent of xy-theme.css, so helper classes outside the flow see it too.
  String.raw`:root$`,
  // The steps of a keyframe animation are not selectors of the page.
  String.raw`(?:from|to)$`,
];

/** Everything a structural rule may set; colour, font and spacing are not on the list. */
const STRUCTURAL = [
  'position',
  'inset',
  'top',
  'right',
  'bottom',
  'left',
  'width',
  'height',
  'z-index',
  'overflow',
  'display',
  'box-sizing',
  'direction',
  'transform',
  'translate',
  'transform-origin',
  'pointer-events',
  'touch-action',
  'user-select',
  '-webkit-user-select',
];

export default {
  extends: ['stylelint-config-standard'],
  rules: {
    // The kit is a fork of the upstream stylesheets, kept recognisably the same so that a later
    // upstream change can be applied by hand. These rules would rewrite it without changing it.
    'alpha-value-notation': null,
    'color-function-alias-notation': null,
    'color-function-notation': null,
    'color-hex-length': null,
    'comment-empty-line-before': null,
    'custom-property-empty-line-before': null,
    // Upstream merges its theme into the structural rule, where the later declaration wins.
    'declaration-block-no-duplicate-custom-properties': null,
    'declaration-block-no-duplicate-properties': null,
    'declaration-empty-line-before': null,
    'length-zero-no-unit': null,
    'declaration-block-no-redundant-longhand-properties': null,
    'no-descending-specificity': null,
    'property-no-vendor-prefix': null, // Safari still needs -webkit-user-select
    'rule-empty-line-before': null,
    'selector-class-pattern': null, // upstream class names are `angular-flow__node`
    'value-keyword-case': null, // `CanvasText` and `visibleStroke` as upstream writes them
  },
  overrides: [
    {
      files: ['../../packages/core/styles/**/*.css'],
      rules: {
        'selector-disallowed-list': [
          [new RegExp(String.raw`^(?!\.angular-flow|${KIT_EXCEPTIONS.join('|')})`)],
          { splitList: true, message: 'Kit selectors start with .angular-flow (tools/styles/stylelint.config.mjs).' },
        ],
      },
    },
    {
      files: ['../../packages/primitives/styles/**/*.css'],
      rules: {
        'property-allowed-list': [
          STRUCTURAL,
          { message: 'primitives.css holds structural rules only, no colour, font or spacing.' },
        ],
        'selector-disallowed-list': [
          [/^(?!\.wl-)/],
          { splitList: true, message: 'Primitives selectors start with a .wl- output class.' },
        ],
      },
    },
  ],
};
