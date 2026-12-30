import type { Metrics as UptimeMetrics } from '@/tools/system/uptime/metrics.js';

/**
 * Reads host uptime and load averages.
 */
export interface Reader {
  readonly read: () => UptimeMetrics;
}
