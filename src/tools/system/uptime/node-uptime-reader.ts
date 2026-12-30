import * as os from 'node:os';
import type { Ro } from '@/core/readonly/ro.js';
import type { Metrics as UptimeMetrics } from '@/tools/system/uptime/metrics.js';
import type { Reader as UptimeReader } from '@/tools/system/uptime/reader.js';

type OsSource = Pick<typeof os, 'loadavg' | 'uptime'>;

/**
 * Uptime reader backed by Node's OS module or an injected source.
 */
export class NodeUptimeReader implements UptimeReader {
  private readonly system: Ro<OsSource>;

  /**
   * Creates the node uptime reader instance.
   *
   * @param system The system input.
   */
  public constructor(system: Ro<OsSource> = os) {
    this.system = system;
  }

  /**
   * Reads uptime seconds and a copy of the load averages.
   *
   * @returns The resulting value.
   */
  public readonly read: UptimeReader['read'] = (): UptimeMetrics => ({
    load: [...this.system.loadavg()],
    seconds: this.system.uptime(),
  });
}
