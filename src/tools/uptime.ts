import * as os from 'node:os';
import {
  NUMBER_3600,
  NUMBER_86400,
  ONE,
  SIXTY,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TBoolean,
  TObject,
  TOptional,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { flagField } from './cp.js';
import { typebox } from '../core/typebox.js';
const inputSchema: TObject<{ loadAverage: TOptional<TBoolean>; pretty: TOptional<TBoolean> }> = typebox.object(
  {
    loadAverage: flagField('Append the 1/5/15-minute load averages.'),
    pretty: typebox.optional(typebox.boolean({ description: 'Human-readable duration instead of seconds (`-p`).' })),
  },
  { additionalProperties: false },
);

/** Formats an uptime duration in human units. @param seconds - @returns */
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
export const uptimeTool: ToolSpec<Static<typeof inputSchema>> = {
  description: 'Print system uptime in seconds or human-readable form, optionally with load averages.',
  mutates: false,
  name: 'uptime',
  pipeable: false,
  async run(
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<{ loadAverage?: boolean; pretty?: boolean }>,
  ): Promise<ToolResult> {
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
  schema: inputSchema,
};
