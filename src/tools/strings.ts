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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7Im1pbkxlbmd0aCI6eyJt
  aW5pbXVtIjoxLCJtYXhpbXVtIjoyNTUsImRlc2NyaXB0aW9uIjoiTWluaW11bSBwcmludGFibGUgcnVuIGxlbmd0aC4gRGVmYXVs
  dDogNC4iLCJ0eXBlIjoiaW50ZWdlciJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IkZpbGVzIHRvIHNjYW4uIE9taXQgdG8gcmVh
  ZCBzdGRpbi4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX19fQ==
`);
const extract = function extract(data: Buf, minLength: number): string {
  const text: string = data.toString('latin1');
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu')) ?? [];
  return matches.length === ZERO ? '' : `${matches.join('\n')}\n`;
};
const STRINGS_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkV4dHJhY3QgcHJpbnRhYmxlIEFTQ0lJIHJ1bnMgZnJvbSBiaW5hcnkgZmlsZXMgb3Igc3RkaW4gKGAt
  bmAgbWluaW11bSBsZW5ndGgpLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoic3RyaW5ncyIsInBpcGVhYmxlIjoic291cmNlIn0=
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
