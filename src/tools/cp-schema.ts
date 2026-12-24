import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type Input = InputSchemaInput;
type InputSchemaSpec = `
destination:s
source:s?
sources:s[]?
archive:b?
dereference:b?
force:b?
noClobber:b?
preserve:b?
recursive:b?
update:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["destination"],\
"properties":{"destination":{"minLength":1,"type":"string"},"source":{"description":"Alias for a single \
element of \`sources\`.","minLength":1,"type":"string"},"sources":{"minItems":1,"type":"array",\
"items":{"minLength":1,"type":"string"}},"archive":{"description":"Archive mode (\`-a\`): recursive, \
preserve, keep symlinks.","type":"boolean"},"dereference":{"description":"Follow source symlinks \
(\`-L\`); default true.","type":"boolean"},"force":{"description":"Overwrite existing destinations \
(\`-f\`).","type":"boolean"},"noClobber":{"description":"Never overwrite existing files (\`-n\`).",\
"type":"boolean"},"preserve":{"description":"Preserve mode and timestamps (\`-p\`).","type":"boolean"},\
"recursive":{"description":"Copy directories recursively (\`-r\`, \`-R\`).","type":"boolean"},\
"update":{"description":"Copy only when the source is newer (\`-u\`).","type":"boolean"},\
"verbose":{"description":"Report copied paths (\`-v\`).","type":"boolean"}}}
`);
