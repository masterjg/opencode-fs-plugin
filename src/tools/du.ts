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
import type { Ro } from '../core/readonly.js';
import type { Row } from './du-walk.js';
import { toolSpec } from '../core/tool-spec.js';
import { ZERO } from '../core/numbers.js';
const DU_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkVzdGltYXRlIGZpbGUgYW5kIGRpcmVjdG9yeSBzcGFjZSB1c2FnZSB3aXRoIExpbnV4IGBkdWAgc2Vt
  YW50aWNzIChgLXNgLCBgLWFgLCBgLWhgLCBgLWNgLCBgLWRgLCBgLUxgLCBgLXhgKS4gSGFyZCBsaW5rcyBhcmUgY291bnRlZCBv
  bmNlLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoiZHUiLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const duTool: ToolSpec<Input> = toolSpec<Input>(DU_META, [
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
]);
