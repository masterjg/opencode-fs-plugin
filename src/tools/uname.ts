import * as os from 'node:os';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TBoolean,
  TObject,
  TOptional,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';

type Input = Static<typeof inputSchema>;

const inputSchema: TObject<{
  kernel: TOptional<TBoolean>;
  machine: TOptional<TBoolean>;
  nodename: TOptional<TBoolean>;
  release: TOptional<TBoolean>;
  version: TOptional<TBoolean>;
}> = closedObject({
  kernel: flagField('Print the kernel name (`-s`).'),
  machine: flagField('Print the machine hardware name (`-m`).'),
  nodename: flagField('Print the hostname (`-n`).'),
  release: flagField('Print the kernel release (`-r`).'),
  version: flagField('Print the kernel version (`-v`).'),
});

interface UnameColumn {
  flag: keyof Input;
  read: () => string;
}

/** Columns in `uname` output order. */
const COLUMNS: readonly UnameColumn[] = [
  { flag: 'kernel', read: os.type },
  { flag: 'nodename', read: os.hostname },
  { flag: 'release', read: os.release },
  { flag: 'version', read: os.version },
  { flag: 'machine', read: os.machine },
];

/**
 * Reads the enabled columns.
 *
 * @param input - Validated tool input. @param all - Whether every column is enabled.
 * @returns Enabled column values in output order.
 */
const values = (input: DeepReadonly<Input>, all: boolean): string[] => {
  const enabled: readonly UnameColumn[] = COLUMNS.filter(
    (column: DeepReadonly<UnameColumn>): boolean => all || (input[column.flag] ?? false),
  );
  return enabled.map((column: DeepReadonly<UnameColumn>): string => column.read());
};
export const unameTool: ToolSpec<Input> = readTool<Input>(
  'uname',
  'Print system information (`-s`, `-n`, `-r`, `-v`, `-m`); default is all fields.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    await ctx.permission.assertTrusted(['*']);
    const all: boolean = COLUMNS.every((column: DeepReadonly<UnameColumn>): boolean => !(input[column.flag] ?? false));
    return textResult(`${values(input, all).join(' ')}\n`, {});
  },
);
