import { type CommRows, mergeRows } from './comm-columns.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { fs } from '../core/runtime.js';
import { readOnlyTool } from '../core/tool-spec.js';
import { resolveFollowedPath } from './cp.js';
import type { Ro } from '../core/readonly.js';
import { splitLines } from '../core/format.js';
import type { Static } from '@sinclair/typebox';
import { syscall } from '../core/fsutil.js';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    left: schemaString({ description: 'First sorted file.', minLength: ONE }),
    outputDelimiter: schemaOptional(schemaString({ description: 'Column separator. Default: tab.' })),
    right: schemaString({ description: 'Second sorted file.', minLength: ONE }),
    suppress1: schemaOptional(schemaBoolean({ description: 'Suppress column 1 (`-1`).' })),
    suppress2: schemaOptional(schemaBoolean({ description: 'Suppress column 2 (`-2`).' })),
    suppress3: schemaOptional(schemaBoolean({ description: 'Suppress column 3 (`-3`).' })),
  },
  { additionalProperties: false },
);
const readRows = async (ctx: Ctx, left: string, right: string): Promise<CommRows> => {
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
export const commTool: ToolSpec<Input> = readOnlyTool<Input>(
  'comm',
  'Compare two sorted files column by column (`-1`, `-2`, `-3`, `--output-delimiter`).',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const rows: CommRows = await readRows(
        ctx,
        input.left,
        input.right,
      );
      const output: string[] = mergeRows(rows, input);
      return textResult(output.length > ZERO ? `${output.join('\n')}\n` : '', { lines: output.length });
    },
  ],
);
