import type { Buf, Ro } from '../core/readonly.js';
import {
  BYTE_COUNT,
  FOUR,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { collect, inputStream } from '../core/stream.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  schemaArray,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    minLength: schemaOptional(
      schemaInteger(
        {
          description: 'Minimum printable run length. Default: 4.',
          maximum: BYTE_COUNT - ONE,
          minimum: ONE,
        },
      ),
    ),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to scan. Omit to read stdin.' }),
    ),
  },
  { additionalProperties: false },
);
const extract = function extract(data: Buf, minLength: number): string {
  const text: string = data.toString('latin1');
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu')) ?? [];
  return matches.length === ZERO ? '' : `${matches.join('\n')}\n`;
};
const runStrings = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
  const minLength: number = input.minLength ?? FOUR;
  if (targets.length === ZERO) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return textResult(extract(data, minLength), { files: ZERO });
  }
  const chunks: string[] = await mapLimit(
    targets,
    ctx.concurrency,
    async ({ full }: Ro<InputTarget>): Promise<string> => {
      const data: Buffer = await collect(inputStream([full], NO_VALUE));
      return extract(data, minLength);
    },
    ctx.signal,
  );
  return textResult(chunks.join(''), { files: targets.length });
};
export const stringsTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'strings',
  'Extract printable ASCII runs from binary files or stdin (`-n` minimum length).',
  [inputSchema, runStrings],
);
