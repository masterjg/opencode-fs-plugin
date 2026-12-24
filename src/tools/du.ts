import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { type Input, inputSchema } from './du-schema.js';
import { type Measured, measureRoot } from './du-measure.js';
import { eachSequential } from '../core/sequential.js';
import { formatSize } from './df.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Row } from './du-walk.js';
import { ZERO } from '../core/numbers.js';

export const duTool: ToolSpec<Input> = readOnlyTool<Input>(
  'du',
  'Estimate file and directory space usage with Linux `du` semantics (`-s`, `-a`, `-h`, `-c`, `-d`, '
  + '`-L`, `-x`). Hard links are counted once.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const rows: Row[] = [];
      const paths: readonly string[] = input.paths ?? ['.'];
      let grand: number = 0;
      await eachSequential(paths, async (requested): Promise<void> => {
        const measured: Extract<Measured, object> = await measureRoot(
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
        .map((row: Ro<Row>): string => `${formatSize(row.bytes, input.human ?? false)}\t${row.path}`)
        .join('\n');
      return textResult(text.length > ZERO ? `${text}\n` : '', { total: grand });
    },
  ],
);
