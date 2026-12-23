import {
  BYTE_MAX,
  FOUR,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  closedObject,
  defineTool,
  intField,
  pathsField,
} from '../core/text-tool.js';
import { collect, inputStream } from '../core/stream.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import type { DeepReadonly } from '../core/readonly.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { textResult } from '../core/types.js';

const inputSchema = closedObject({
  minLength: intField(
    'Minimum printable run length. Default: 4.',
    ONE,
    BYTE_MAX,
  ),
  paths: pathsField('Files to scan. Omit to read stdin.'),
});

/**
 * Extracts printable runs at or above the minimum length.
 *
 * @param data - Input bytes. @param minLength - Minimum run length. @returns Matching runs, one per line.
 */
const extract = function extract(data: DeepReadonly<Buffer>, minLength: number): string {
  const text: string = data.toString('latin1');
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu')) ?? [];
  return matches.length === ZERO ? '' : `${matches.join('\n')}\n`;
};
export const stringsTool = defineTool(
  'source',
  'strings',
  'Extract printable ASCII runs from binary files or stdin (`-n` minimum length).',
  inputSchema,
  async (ctx, input, io) => {
    const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
    const minLength: number = input.minLength ?? FOUR;

    if (targets.length === ZERO) {
      const data: Buffer = await collect(inputStream([], io.stdin));
      return textResult(extract(data, minLength), { files: ZERO });
    }

    const chunks: string[] = await mapLimit(
      targets,
      ctx.concurrency,
      async ({ full }: DeepReadonly<InputTarget>): Promise<string> => {
        const data: Buffer = await collect(inputStream([full], NO_VALUE));
        return extract(data, minLength);
      },
      ctx.signal,
    );
    return textResult(chunks.join(''), { files: targets.length });
  },
);
