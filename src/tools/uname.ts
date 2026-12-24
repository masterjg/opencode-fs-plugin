import * as os from 'node:os';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
kernel:b?
machine:b?
nodename:b?
release:b?
version:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"kernel":{"description":"Print the kernel \
name (\`-s\`).","type":"boolean"},"machine":{"description":"Print the machine hardware name (\`-m\`).",\
"type":"boolean"},"nodename":{"description":"Print the hostname (\`-n\`).","type":"boolean"},\
"release":{"description":"Print the kernel release (\`-r\`).","type":"boolean"},\
"version":{"description":"Print the kernel version (\`-v\`).","type":"boolean"}}}
`);
interface UnameColumn {
  flag: keyof Input;
  read: () => string;
}
const COLUMNS: readonly UnameColumn[] = [
  { flag: 'kernel', read: os.type },
  { flag: 'nodename', read: os.hostname },
  { flag: 'release', read: os.release },
  { flag: 'version', read: os.version },
  { flag: 'machine', read: os.machine },
];
const values = (input: Ro<Input>, all: boolean): string[] => {
  const enabled: readonly UnameColumn[] = COLUMNS.filter(
    (column: Ro<UnameColumn>): boolean => all || (input[column.flag] ?? false),
  );
  return enabled.map((column: Ro<UnameColumn>): string => column.read());
};
const UNAME_META: string = `
{"description":"Print system information (\`-s\`, \`-n\`, \`-r\`, \`-v\`, \`-m\`); default is all \
fields.","mutates":false,"name":"uname","pipeable":false}
`;
export const unameTool: ToolSpec<Input> = toolSpec<Input>(UNAME_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    await ctx.permission.assertTrusted(['*']);
    const all: boolean = COLUMNS.every((column: Ro<UnameColumn>): boolean => !(input[column.flag] ?? false));
    return textResult(`${values(input, all).join(' ')}\n`, {});
  },
]);
