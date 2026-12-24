import * as os from 'node:os';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_3600,
  NUMBER_86400,
  ONE,
  SIXTY,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
loadAverage:b?
pretty:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImxvYWRBdmVyYWdlIjp7
  ImRlc2NyaXB0aW9uIjoiQXBwZW5kIHRoZSAxLzUvMTUtbWludXRlIGxvYWQgYXZlcmFnZXMuIiwidHlwZSI6ImJvb2xlYW4ifSwi
  cHJldHR5Ijp7ImRlc2NyaXB0aW9uIjoiSHVtYW4tcmVhZGFibGUgZHVyYXRpb24gaW5zdGVhZCBvZiBzZWNvbmRzIChgLXBgKS4i
  LCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
export const pretty = function pretty(seconds: number): string {
  const days: number = Math.floor(seconds / NUMBER_86400);
  const dayRemainder: number = seconds % NUMBER_86400;
  const hours: number = Math.floor(dayRemainder / NUMBER_3600);
  const hourRemainder: number = seconds % NUMBER_3600;
  const minutes: number = Math.floor(hourRemainder / SIXTY);
  const parts: string[] = [];
  if (days > ZERO) {
    parts.push(`${String(days)} day${days === ONE ? '' : 's'}`);
  }
  if (hours > ZERO) {
    parts.push(`${String(hours)} hour${hours === ONE ? '' : 's'}`);
  }
  parts.push(`${String(minutes)} minute${minutes === ONE ? '' : 's'}`);
  return `up ${parts.join(', ')}`;
};
const UPTIME_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlByaW50IHN5c3RlbSB1cHRpbWUgaW4gc2Vjb25kcyBvciBodW1hbi1yZWFkYWJsZSBmb3JtLCBvcHRp
  b25hbGx5IHdpdGggbG9hZCBhdmVyYWdlcy4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InVwdGltZSIsInBpcGVhYmxlIjpmYWxz
  ZX0=
`;
export const uptimeTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(UPTIME_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
    await ctx.permission.assertTrusted(['*']);
    const seconds: number = os.uptime();
    const base: string = input.pretty ?? false ? pretty(seconds) : `${seconds.toFixed(TWO)} seconds`;
    const load: string
      = input.loadAverage ?? false
        ? ` load average: ${os
          .loadavg()
          .map((value: number): string => value.toFixed(TWO))
          .join(', ')}`
        : '';
    return textResult(`${base}${load}\n`, { load: os.loadavg(), seconds });
  },
]);
