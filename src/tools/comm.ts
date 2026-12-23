import {
  closedObject,
  flagField,
  mutationTool,
  resolveFollowedPath,
} from './cp.js';
import { type CommRows, mergeRows } from './comm-columns.js';
import { ONE, ZERO } from '../core/numbers.js';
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
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { splitLines } from '../core/format.js';
import { syscall } from '../core/fsutil.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  left: TString;
  outputDelimiter: TOptional<TString>;
  right: TString;
  suppress1: TOptional<TBoolean>;
  suppress2: TOptional<TBoolean>;
  suppress3: TOptional<TBoolean>;
}> = closedObject({
  left: typebox.string({ description: 'First sorted file.', minLength: ONE }),
  outputDelimiter: typebox.optional(typebox.string({ description: 'Column separator. Default: tab.' })),
  right: typebox.string({ description: 'Second sorted file.', minLength: ONE }),
  suppress1: flagField('Suppress column 1 (`-1`).'),
  suppress2: flagField('Suppress column 2 (`-2`).'),
  suppress3: flagField('Suppress column 3 (`-3`).'),
});

/** @param ctx - @param left - @param right - @returns */
const readRows = async (ctx: DeepReadonly<RunContext>, left: string, right: string): Promise<CommRows> => {
  const leftFull: string = await resolveFollowedPath(
    ctx,
    left,
    false,
  );
  const rightFull: string = await resolveFollowedPath(
    ctx,
    right,
    false,
  );
  const [leftRows, rightRows]: [string[], string[]] = await syscall(
    async (): Promise<[string[], string[]]> => await Promise.all([
      fs.readFile(leftFull, 'utf8').then((text: string): string[] => splitLines(text)),
      fs.readFile(rightFull, 'utf8').then((text: string): string[] => splitLines(text)),
    ]),
  );
  return { left: leftRows, right: rightRows };
};

export const commTool: ToolSpec<Input> = mutationTool(
  'comm',
  'Compare two sorted files column by column (`-1`, `-2`, `-3`, `--output-delimiter`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const rows: CommRows = await readRows(
      ctx,
      input.left,
      input.right,
    );
    const output: string[] = mergeRows(rows, input);
    return textResult(output.length > ZERO ? `${output.join('\n')}\n` : '', { lines: output.length });
  },
  false,
);
