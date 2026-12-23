import { collect, inputStream } from '../core/stream.js';
import {
  FOUR,
  NUMBER_76,
  ONE,
  PAGE_SIZE,
  ZERO,
} from '../core/numbers.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
const inputSchema = typebox.object(
  {
    decode: typebox.optional(typebox.boolean({ description: 'Decode base64 instead of encoding (`-d`).' })),
    ignoreGarbage: typebox.optional(
      typebox.boolean({ description: 'Drop non-base64 characters while decoding (`-i`).' }),
    ),
    paths: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
    ),
    wrap: typebox.optional(
      typebox.integer({
        description: 'Encoded line width; 0 disables wrapping. Default: 76.',
        maximum: PAGE_SIZE,
        minimum: ZERO,
      }),
    ),
  },
  { additionalProperties: false },
);
type Input = Static<typeof inputSchema>;

/**
 * Encodes one buffer at the requested line width.
 *
 * @param data - Input bytes.
 * @param wrap - Encoded line width; 0 disables wrapping.
 * @returns Encoded result.
 */
const encodeResult = function encodeResult(data: DeepReadonly<Buffer>, wrap: number): ToolResult {
  const encoded: string = data.toString('base64');
  const body: string = wrap > ZERO ? encoded.replace(new RegExp(`.{1,${String(wrap)}}`, 'gu'), '$&\n') : `${encoded}\n`;
  return textResult(body, { bytes: data.length, encoded: true });
};

/**
 * Decodes one buffer and validates the base64 alphabet.
 *
 * @param data - Input bytes.
 * @param ignoreGarbage - Whether non-base64 characters are dropped.
 * @returns Decoded result.
 */
const decodeResult = function decodeResult(data: DeepReadonly<Buffer>, ignoreGarbage: boolean): ToolResult {
  const cleaned: string = ignoreGarbage
    ? data.toString('latin1').replaceAll(/[^A-Za-z0-9+/=]/gu, '')
    : data.toString('latin1').replaceAll(/\s+/gu, '');
  if (cleaned.length % FOUR === ONE || !(/^[A-Za-z0-9+/]*={0,2}$/u).test(cleaned)) {
    throw new FsError('Invalid base64 input.', 'invalid');
  }
  const decoded: Buffer<ArrayBuffer> = Buffer.from(cleaned, 'base64');
  return {
    exitCode: ZERO,
    metadata: { bytes: decoded.length, encoded: false },
    stdout: decoded,
  };
};
export const base64Tool: ToolSpec<Input> = {
  description: 'Encode files or stdin as base64, or decode base64 (`-d`, `-i`, `-w`). Decoded bytes may be binary.',
  mutates: false,
  name: 'base64',
  pipeable: 'source',
  run: async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> => {
    const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
    const data: Buffer = await collect(
      inputStream(
        targets.map((entry: DeepReadonly<InputTarget>): string => entry.full),
        io.stdin,
      ),
    );
    return input.decode ?? false
      ? decodeResult(data, input.ignoreGarbage ?? false)
      : encodeResult(data, input.wrap ?? NUMBER_76);
  },
  schema: inputSchema,
};
