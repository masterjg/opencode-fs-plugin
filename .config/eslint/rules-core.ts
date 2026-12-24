import { decodeRuleList } from './rule-data.js';

/** Core ESLint rule entries. */
export const CORE_RULES = decodeRuleList(`
[["accessor-pairs",["error",{"enforceForTSTypes":true}]],["array-callback-return",["error",\
{"checkForEach":true}]],["complexity",["error",{"max":7,"variant":"modified"}]],["func-name-matching",\
["error",{"considerPropertyDescriptor":true,"includeCommonJSModuleExports":true}]],\
["grouped-accessor-pairs",["error","getBeforeSet",{"enforceForTSTypes":true}]],\
["logical-assignment-operators",["error","always",{"enforceForIfStatements":true}]],["max-depth",["error",\
{"max":3}]],["max-lines",["error",{"max":200}]],["max-lines-per-function",["error",{"IIFEs":true,"max":30,\
"skipBlankLines":true,"skipComments":true}]],["max-nested-callbacks",["error",\
{"checkConstructorCallCallbacks":true,"max":3}]],["max-statements",["error",20]],\
["no-constant-binary-expression",["error",{"checkRelationalComparisons":true}]],["no-continue","off"],\
["no-duplicate-imports",["error",{"includeExports":true}]],["no-else-return",["error",\
{"allowElseIf":false}]],["no-empty",["error",{"allowEmptyCatch":true}]],["no-extra-boolean-cast",["error",\
{"enforceForInnerExpressions":true}]],["no-fallthrough",["error",\
{"reportUnusedFallthroughComment":true}]],["no-inner-declarations",["error","functions",\
{"blockScopedFunctions":"disallow"}]],["no-irregular-whitespace",["error",{"skipStrings":false}]],\
["no-return-assign",["error","always"]],["no-sequences",["error",{"allowInParentheses":false}]],\
["no-ternary","off"],["no-underscore-dangle",["error",{"allowFunctionParams":false,\
"allowInArrayDestructuring":false,"allowInObjectDestructuring":false,"enforceInClassFields":true,\
"enforceInMethodNames":true}]],["no-unmodified-loop-condition",["error",\
{"checkConditionalExpressions":true}]],["no-unsafe-optional-chaining",["error",\
{"disallowArithmeticOperators":true}]],["one-var",["error","never"]],["prefer-arrow-callback",["error",\
{"allowUnboundThis":false}]],["prefer-const",["error",{"destructuring":"all"}]],["prefer-regex-literals",\
["error",{"disallowRedundantWrapping":true}]],["preserve-caught-error",["error",\
{"requireCatchParameter":true}]],["sort-imports",["error",{"ignoreCase":true}]],["sort-keys",["error",\
"asc",{"caseSensitive":false,"natural":true}]],["sort-vars",["error",{"ignoreCase":true}]],["strict",\
["error","global"]],["use-isnan",["error",{"enforceForIndexOf":true}]],["valid-typeof",["error",\
{"requireStringLiterals":true}]],["vars-on-top","off"]]
`);
