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
{"additionalProperties":false,"type":"object","properties":{"loadAverage":{"description":"Append the \
1/5/15-minute load averages.","type":"boolean"},"pretty":{"description":"Human-readable duration instead \
of seconds (\`-p\`).","type":"boolean"}}}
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
{"description":"Print system uptime in seconds or human-readable form, optionally with load averages.",\
"mutates":false,"name":"uptime","pipeable":false}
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
