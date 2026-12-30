import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NodeUptimeReader } from '@/tools/system/uptime/node-uptime-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TimeUnits } from '@/core/time-units.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as UptimeInput } from '@/tools/system/uptime/input.js';
import type { Metrics as UptimeMetrics } from '@/tools/system/uptime/metrics.js';
import type { Reader as UptimeReader } from '@/tools/system/uptime/reader.js';

const LOAD_DECIMAL_PLACES = 2;

const SECONDS_DECIMAL_PLACES = 2;

/**
 * Executes the `uptime` tool against an injectable metrics reader.
 */
export class Handler implements ToolHandler<UptimeInput> {
  private readonly reader: Ro<UptimeReader>;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the handler instance.
   *
   * @param reader The reader input.
   */
  public constructor(reader: Ro<UptimeReader> = new NodeUptimeReader()) {
    this.reader = reader;
  }

  /**
   * Handles the formatted load operation.
   *
   * @param load The load input.
   * @returns The resulting value.
   */
  private static formattedLoad(load: readonly number[]): string {
    return load.map((value: number): string => value.toFixed(LOAD_DECIMAL_PLACES)).join(', ');
  }

  /**
   * Handles the plural operation.
   *
   * @param count The count input.
   * @param unit The unit input.
   * @returns The resulting value.
   */
  private static plural(count: number, unit: string): string {
    return `${String(count)} ${unit}${count === CollectionSizes.single ? '' : 's'}`;
  }

  /**
   * Handles the pretty operation.
   *
   * @param seconds The seconds input.
   * @returns The resulting value.
   */
  private static pretty(seconds: number): string {
    const days: number = Math.floor(seconds / TimeUnits.secondsPerDay);
    const dayRemainder: number = seconds % TimeUnits.secondsPerDay;
    const hours: number = Math.floor(dayRemainder / TimeUnits.secondsPerHour);
    const hourRemainder: number = seconds % TimeUnits.secondsPerHour;
    const minutes: number = Math.floor(hourRemainder / TimeUnits.secondsPerMinute);
    const parts: string[] = [];
    if (days > CollectionSizes.empty) {
      parts.push(Handler.plural(days, 'day'));
    }
    if (hours > CollectionSizes.empty) {
      parts.push(Handler.plural(hours, 'hour'));
    }
    parts.push(Handler.plural(minutes, 'minute'));
    return `up ${parts.join(', ')}`;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<UptimeInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const metrics: UptimeMetrics = this.reader.read();
    const pretty: boolean = input.pretty ?? false;
    const loadAverage: boolean = input.loadAverage ?? false;
    const base: string = pretty
      ? Handler.pretty(metrics.seconds)
      : `${metrics.seconds.toFixed(SECONDS_DECIMAL_PLACES)} seconds`;
    const load: string = loadAverage
      ? ` load average: ${Handler.formattedLoad(metrics.load)}`
      : '';
    return this.results.text(`${base}${load}\n`, { load: metrics.load, seconds: metrics.seconds });
  }
}
