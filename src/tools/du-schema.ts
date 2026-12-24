import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type Input = InputSchemaInput;
type InputSchemaSpec = `
all:b?
follow:b?
human:b?
maxDepth:i?
oneFileSystem:b?
paths:s[]?
summarize:b?
total:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"all":{"description":"Print every file, not \
just directories (\`-a\`).","type":"boolean"},"follow":{"description":"Follow symlinks (\`-L\`).",\
"type":"boolean"},"human":{"description":"Human-readable sizes (\`-h\`).","type":"boolean"},\
"maxDepth":{"description":"Maximum recursion depth (\`-d\`).","minimum":0,"type":"integer"},\
"oneFileSystem":{"description":"Stay on the starting filesystem (\`-x\`).","type":"boolean"},\
"paths":{"description":"Paths to measure. Default: ['.'].","type":"array","items":{"minLength":1,\
"type":"string"}},"summarize":{"description":"Only print a total per argument (\`-s\`).",\
"type":"boolean"},"total":{"description":"Print a grand total (\`-c\`).","type":"boolean"}}}
`);
