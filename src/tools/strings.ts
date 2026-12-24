import type { Buf, Ro } from '../core/readonly.js';
import { collect, inputStream } from '../core/stream.js';
import { FOUR, ZERO } from '../core/numbers.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
minLength:i?
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"minLength":{"minimum":1,"maximum":255,\
"description":"Minimum printable run length. Default: 4.","type":"integer"},"paths":{"description":"Files \
to scan. Omit to read stdin.","type":"array","items":{"minLength":1,"type":"string"}}}}
`);
const extract = function extract(data: Buf, minLength: number): string {
  const text: string = data.toString('latin1');
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu')) ?? [];
  return matches.length === ZERO ? '' : `${matches.join('\n')}\n`;
};
const STRINGS_META: string = `
{"description":"Extract printable ASCII runs from binary files or stdin (\`-n\` minimum length).",\
"mutates":false,"name":"strings","pipeable":"source"}
`;
export const stringsTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(STRINGS_META, [
  inputSchema,
  async (ctx, input, io): Exclude<Extract<Exclude<Extract<ToolPromise, unknown>, never>, unknown>, never> => {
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
  },
]);
