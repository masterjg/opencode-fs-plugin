import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { NodeUptimeReader } from './node-uptime-reader.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TWENTY_FOUR } from '@/core/support/numbers/values/twenty-four.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import type { Input as UptimeInput } from './input.js';
import type { Metrics as UptimeMetrics } from './metrics.js';
import type { Reader as UptimeReader } from './reader.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const SECONDS_PER_HOUR = SIXTY * SIXTY;
const SECONDS_PER_DAY = SECONDS_PER_HOUR * TWENTY_FOUR;

/** Executes the `uptime` tool against an injectable metrics reader. */
export class Handler implements ToolHandler<UptimeInput> {
  private readonly reader: Ro<UptimeReader>;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(reader: Ro<UptimeReader> = new NodeUptimeReader()) {
    this.reader = reader;
  }

  private static formattedLoad(load: readonly number[]): string {
    return load.map((value: number): string => value.toFixed(TWO)).join(', ');
  }

  private static plural(count: number, unit: string): string {
    return `${String(count)} ${unit}${count === ONE ? '' : 's'}`;
  }

  private static pretty(seconds: number): string {
    const days: number = Math.floor(seconds / SECONDS_PER_DAY);
    const dayRemainder: number = seconds % SECONDS_PER_DAY;
    const hours: number = Math.floor(dayRemainder / SECONDS_PER_HOUR);
    const hourRemainder: number = seconds % SECONDS_PER_HOUR;
    const minutes: number = Math.floor(hourRemainder / SIXTY);
    const parts: string[] = [];
    if (days > ZERO) {
      parts.push(Handler.plural(days, 'day'));
    }
    if (hours > ZERO) {
      parts.push(Handler.plural(hours, 'hour'));
    }
    parts.push(Handler.plural(minutes, 'minute'));
    return `up ${parts.join(', ')}`;
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<UptimeInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const metrics: UptimeMetrics = this.reader.read();
    const pretty: boolean = input.pretty ?? false;
    const loadAverage: boolean = input.loadAverage ?? false;
    const base: string = pretty
      ? Handler.pretty(metrics.seconds)
      : `${metrics.seconds.toFixed(TWO)} seconds`;
    const load: string = loadAverage
      ? ` load average: ${Handler.formattedLoad(metrics.load)}`
      : '';
    return this.results.text(`${base}${load}\n`, { load: metrics.load, seconds: metrics.seconds });
  }
}
