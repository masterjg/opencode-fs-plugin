import * as os from 'node:os';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
} from '../core/schema-builder.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    kernel: schemaOptional(schemaBoolean({ description: 'Print the kernel name (`-s`).' })),
    machine: schemaOptional(schemaBoolean({ description: 'Print the machine hardware name (`-m`).' })),
    nodename: schemaOptional(schemaBoolean({ description: 'Print the hostname (`-n`).' })),
    release: schemaOptional(schemaBoolean({ description: 'Print the kernel release (`-r`).' })),
    version: schemaOptional(schemaBoolean({ description: 'Print the kernel version (`-v`).' })),
  },
  { additionalProperties: false },
);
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
const runUname = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  await ctx.permission.assertTrusted(['*']);
  const all: boolean = COLUMNS.every((column: Ro<UnameColumn>): boolean => !(input[column.flag] ?? false));
  return textResult(`${values(input, all).join(' ')}\n`, {});
};
export const unameTool: ToolSpec<Input> = readOnlyTool<Input>(
  'uname',
  'Print system information (`-s`, `-n`, `-r`, `-v`, `-m`); default is all fields.',
  [inputSchema, runUname],
);
