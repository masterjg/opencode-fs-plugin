import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
type CpioSchemaSpec = `
archive:s
directory:s?
input:s?
member:s?
members:s[]?
mode:l(create|list|extract)
paths:s[]?
verbose:b?
`;
type CpioSchemaInput = SchemaInput<CpioSchemaSpec>;
export const cpioSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["archive","mode"],\
"properties":{"archive":{"description":"Archive path (\`-F\`).","minLength":1,"type":"string"},\
"directory":{"description":"Base directory for member names or extraction.","type":"string"},\
"input":{"description":"Text data to archive when paths are omitted.","type":"string"},\
"member":{"description":"Archive member name for stream input.","type":"string"},\
"members":{"description":"Only these members.","type":"array","items":{"minLength":1,"type":"string"}},\
"mode":{"description":"Operation (\`-o\`, \`-t\`, \`-i\`).","anyOf":[{"const":"create","type":"string"},\
{"const":"list","type":"string"},{"const":"extract","type":"string"}]},"paths":{"description":"Members to \
create.","type":"array","items":{"minLength":1,"type":"string"}},"verbose":{"description":"List processed \
members (\`-v\`).","type":"boolean"}}}
`);
export type CpioInput = CpioSchemaInput;
