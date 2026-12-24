import type { Buf, Ro } from '../core/readonly.js';
import { collect, inputStream } from '../core/stream.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  FOUR,
  NUMBER_76,
  ONE,
  PAGE_SIZE,
  ZERO,
} from '../core/numbers.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { FsError } from '../core/errors.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    decode: schemaOptional(schemaBoolean({ description: 'Decode base64 instead of encoding (`-d`).' })),
    ignoreGarbage: schemaOptional(
      schemaBoolean({ description: 'Drop non-base64 characters while decoding (`-i`).' }),
    ),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
    ),
    wrap: schemaOptional(
      schemaInteger(
        {
          description: 'Encoded line width; 0 disables wrapping. Default: 76.',
          maximum: PAGE_SIZE,
          minimum: ZERO,
        },
      ),
    ),
  },
  { additionalProperties: false },
);

const encodeResult = function encodeResult(data: Buf, wrap: number): ToolResult {
  const encoded: string = data.toString('base64');
  const body: string = wrap > ZERO ? encoded.replace(new RegExp(`.{1,${String(wrap)}}`, 'gu'), '$&\n') : `${encoded}\n`;
  return textResult(body, { bytes: data.length, encoded: true });
};
const decodeResult = function decodeResult(data: Buf, ignoreGarbage: boolean): ToolResult {
  const cleaned: string = ignoreGarbage
    ? data.toString('latin1').replaceAll(/[^A-Za-z0-9+/=]/gu, '')
    : data.toString('latin1').replaceAll(/\s+/gu, '');
  if (cleaned.length % FOUR === ONE || !(/^[A-Za-z0-9+/]*={0,2}$/u).test(cleaned)) {
    throw new FsError('Invalid base64 input.', 'invalid');
  }
  const decoded: Buffer<ArrayBuffer> = Buffer.from(cleaned, 'base64');
  return { ...{ exitCode: ZERO, metadata: { bytes: decoded.length, encoded: false } }, ...{ stdout: decoded } };
};
export const base64Tool: ToolSpec<Input> = sourceTool<Input>(
  'base64',
  'Encode files or stdin as base64, or decode base64 (`-d`, `-i`, `-w`). Decoded bytes may be binary.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
      const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
      const data: Buffer = await collect(
        inputStream(targets.map((entry: Ro<InputTarget>): string => entry.full), io.stdin),
      );
      return input.decode ?? false
        ? decodeResult(data, input.ignoreGarbage ?? false)
        : encodeResult(data, input.wrap ?? NUMBER_76);
    },
  ],
);
