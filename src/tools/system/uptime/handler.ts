import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { NodeUptimeReader } from './node-uptime-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as UptimeInput } from './input.js';
import type { Metrics as UptimeMetrics } from './metrics.js';
import type { Reader as UptimeReader } from './reader.js';
import { Values } from '@/core/support/numbers/values.js';

const SECONDS_PER_HOUR = Values.sixty * Values.sixty;
const SECONDS_PER_DAY = SECONDS_PER_HOUR * Values.twentyFour;

/** Executes the `uptime` tool against an injectable metrics reader. */
export class Handler implements ToolHandler<UptimeInput> {
  private readonly reader: Ro<UptimeReader>;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(reader: Ro<UptimeReader> = new NodeUptimeReader()) {
    this.reader = reader;
  }

  private static formattedLoad(load: readonly number[]): string {
    return load.map((value: number): string => value.toFixed(Digits.two)).join(', ');
  }

  private static plural(count: number, unit: string): string {
    return `${String(count)} ${unit}${count === Digits.one ? '' : 's'}`;
  }

  private static pretty(seconds: number): string {
    const days: number = Math.floor(seconds / SECONDS_PER_DAY);
    const dayRemainder: number = seconds % SECONDS_PER_DAY;
    const hours: number = Math.floor(dayRemainder / SECONDS_PER_HOUR);
    const hourRemainder: number = seconds % SECONDS_PER_HOUR;
    const minutes: number = Math.floor(hourRemainder / Values.sixty);
    const parts: string[] = [];
    if (days > Digits.zero) {
      parts.push(Handler.plural(days, 'day'));
    }
    if (hours > Digits.zero) {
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
      : `${metrics.seconds.toFixed(Digits.two)} seconds`;
    const load: string = loadAverage
      ? ` load average: ${Handler.formattedLoad(metrics.load)}`
      : '';
    return this.results.text(`${base}${load}\n`, { load: metrics.load, seconds: metrics.seconds });
  }
}
