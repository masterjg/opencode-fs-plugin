import { decodeRuleList } from './rule-data.js';

/** Stylistic ESLint rule entries. */
export const STYLISTIC_RULES = decodeRuleList(`
[["@stylistic/arrow-parens",["error","as-needed"]],["@stylistic/comma-dangle",["error",\
"always-multiline"]],["@stylistic/curly-newline",["error",{"consistent":false,"minElements":1,\
"multiline":true}]],["@stylistic/indent",["error",2,{"VariableDeclarator":"first"}]],\
["@stylistic/lines-around-comment",["error",{"afterHashbangComment":true,"allowArrayStart":true,\
"allowBlockStart":true,"allowClassStart":true,"allowObjectStart":true,"applyDefaultIgnorePatterns":false,\
"beforeLineComment":true}]],["@stylistic/lines-between-class-members",["error","always",\
{"exceptAfterOverload":false}]],["@stylistic/list-style",["error",{"singleLine":{"maxItems":2}}]],\
["@stylistic/max-len",["error",{"code":120,"tabWidth":2}]],["@stylistic/multiline-ternary",["error",\
"always-multiline"]],["@stylistic/no-confusing-arrow",["error",{"allowParens":false}]],\
["@stylistic/no-mixed-operators","error"],["@stylistic/no-mixed-spaces-and-tabs","error"],\
["@stylistic/no-multiple-empty-lines",["error",{"max":1}]],["@stylistic/no-tabs","error"],\
["@stylistic/one-var-declaration-per-line","off"],["@stylistic/operator-linebreak",["error","before"]],\
["@stylistic/padded-blocks",["error","never"]],["@stylistic/quote-props",["error","as-needed"]],\
["@stylistic/quotes",["error","single",{"allowTemplateLiterals":"avoidEscape","avoidEscape":true}]],\
["@stylistic/space-before-function-paren",["error",{"anonymous":"never","named":"never"}]],\
["@stylistic/template-tag-spacing",["error","always"]],["@stylistic/wrap-iife",["error","inside",\
{"functionPrototypeMethods":true}]],["@stylistic/yield-star-spacing",["error","before"]]]
`);
