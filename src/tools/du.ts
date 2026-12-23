import { type Input, inputSchema } from './du-schema.js';
import { type Measured, measureRoot } from './du-measure.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { formatSize } from './df.js';
import { readTool } from './cp.js';
import type { Row } from './du-walk.js';
import { ZERO } from '../core/numbers.js';

export const duTool: ToolSpec<Input> = readTool<Input>(
  'du',
  [
    'Estimate file and directory space usage with Linux `du` semantics (`-s`, `-a`, `-h`, `-c`, `-d`,',
    '`-L`, `-x`). Hard links are counted once.',
  ].join(' '),
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const rows: Row[] = [];
    const paths: readonly string[] = input.paths ?? ['.'];
    let grand: number = 0;
    await eachSequential(paths, async (requested): Promise<void> => {
      const measured: Measured = await measureRoot(
        ctx,
        input,
        requested,
      );
      rows.push(...measured.rows);
      grand += measured.total;
    });
    if (input.total ?? false) {
      rows.push({ bytes: grand, path: 'total' });
    }
    const text: string = rows
      .map((row: DeepReadonly<Row>): string => `${formatSize(row.bytes, input.human ?? false)}\t${row.path}`)
      .join('\n');
    return textResult(text.length > ZERO ? `${text}\n` : '', { total: grand });
  },
);
