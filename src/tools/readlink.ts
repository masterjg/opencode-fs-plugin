import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  type Mode,
  resolveLink,
  resolveRequested,
} from './readlink-resolve.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
mode:l(raw|canonical|existing|missing)?
noNewline:b?
paths:s[]
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7Im1vZGUiOnsiZGVzY3JpcHRpb24iOiJyYXcsIGNhbm9uaWNhbCAoLWYpLCBleGlzdGluZyAoLWUpLCBvciBtaXNzaW5n
  ICgtbSkuIERlZmF1bHQ6IHJhdy4iLCJhbnlPZiI6W3siY29uc3QiOiJyYXciLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6ImNh
  bm9uaWNhbCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoiZXhpc3RpbmciLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6Im1p
  c3NpbmciLCJ0eXBlIjoic3RyaW5nIn1dfSwibm9OZXdsaW5lIjp7ImRlc2NyaXB0aW9uIjoiRG8gbm90IGFwcGVuZCBhIG5ld2xp
  bmUgKGAtbmApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7Im1pbkl0ZW1zIjoxLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6
  eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX19fQ==
`);
const DEFAULT_MODE = 'raw';
type Input = InputSchemaInput;
const READLINK_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlByaW50IHN5bWJvbGljLWxpbmsgdGFyZ2V0cyBvciBjYW5vbmljYWwgcGF0aHMgd2l0aCBMaW51eCBg
  cmVhZGxpbmtgIHNlbWFudGljcyAoYC1mYCwgYC1lYCwgYC1tYCwgYC1uYCkuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJyZWFk
  bGluayIsInBpcGVhYmxlIjpmYWxzZX0=
`;
export const readlinkTool: ToolSpec<Input> = toolSpec<Input>(READLINK_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<Input>): ToolPromise {
    const mode: Mode = input.mode ?? DEFAULT_MODE;
    const results: string[] = [];
    await eachSequential(input.paths, async (requested): Promise<void> => {
      const target: ResolvedTarget = await resolveRequested(ctx, { mode, requested });
      await ctx.permission.assert([{ boundary: target.full, target }]);
      results.push(await resolveLink({ ...{ ctx, full: target.full }, ...{ mode, requested } }));
    });
    const text: string = results.join(input.noNewline ?? false ? '' : '\n');
    return textResult(input.noNewline ?? false ? text : `${text}\n`, { mode, paths: input.paths });
  },
]);
