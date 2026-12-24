import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
check:b?
checkQuiet:b?
dictionary:b?
field:i?
generalNumeric:b?
humanNumeric:b?
ignoreCase:b?
ignoreLeadingBlanks:b?
ignoreNonPrinting:b?
keys:s[]?
numeric:b?
paths:s[]?
reverse:b?
separator:s?
stable:b?
unique:b?
version:b?
zeroTerminated:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"check":{"description":"Check whether input \
is sorted (\`-c\`).","type":"boolean"},"checkQuiet":{"description":"Check sortedness without output \
(\`-C\`).","type":"boolean"},"dictionary":{"description":"Consider only blanks and alphanumerics \
(\`-d\`).","type":"boolean"},"field":{"description":"Sort by this 1-based field (\`-k\`).","minimum":1,\
"type":"integer"},"generalNumeric":{"description":"Compare general numeric values, including exponents \
(\`-g\`).","type":"boolean"},"humanNumeric":{"description":"Compare human-readable sizes such as 1K, 2M \
(\`-h\`).","type":"boolean"},"ignoreCase":{"description":"Fold case (\`-f\`).","type":"boolean"},\
"ignoreLeadingBlanks":{"description":"Ignore leading blanks (\`-b\`).","type":"boolean"},\
"ignoreNonPrinting":{"description":"Ignore non-printing characters (\`-i\`).","type":"boolean"},\
"keys":{"description":"Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4.","type":"array",\
"items":{"minLength":1,"type":"string"}},"numeric":{"description":"Compare numerically (\`-n\`).",\
"type":"boolean"},"paths":{"description":"Files to sort. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"reverse":{"description":"Reverse the result (\`-r\`).",\
"type":"boolean"},"separator":{"description":"Field separator (\`-t\`). Default: whitespace.",\
"type":"string"},"stable":{"description":"Disable the last-resort whole-line comparison (\`-s\`).",\
"type":"boolean"},"unique":{"description":"Remove duplicate lines (\`-u\`).","type":"boolean"},\
"version":{"description":"Natural version sort (\`-V\`).","type":"boolean"},\
"zeroTerminated":{"description":"NUL-separated records (\`-z\`).","type":"boolean"}}}
`);
export type Input = InputSchemaInput;
export type KeySpec = { endChar?: number; endField?: number }
  & { modifiers: Set<string>; startChar?: number }
  & { startField: number };
