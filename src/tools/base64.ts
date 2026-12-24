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
  ZERO,
} from '../core/numbers.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
decode:b?
ignoreGarbage:b?
paths:s[]?
wrap:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"decode":{"description":"Decode base64 \
instead of encoding (\`-d\`).","type":"boolean"},"ignoreGarbage":{"description":"Drop non-base64 \
characters while decoding (\`-i\`).","type":"boolean"},"paths":{"description":"Files to read. Omit to \
read stdin.","type":"array","items":{"minLength":1,"type":"string"}},"wrap":{"description":"Encoded line \
width; 0 disables wrapping. Default: 76.","maximum":4096,"minimum":0,"type":"integer"}}}
`);
type Input = InputSchemaInput;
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
const BASE64_META: string = `
{"description":"Encode files or stdin as base64, or decode base64 (\`-d\`, \`-i\`, \`-w\`). Decoded bytes \
may be binary.","mutates":false,"name":"base64","pipeable":"source"}
`;
export const base64Tool: ToolSpec<Input> = toolSpec<Input>(BASE64_META, [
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
]);
