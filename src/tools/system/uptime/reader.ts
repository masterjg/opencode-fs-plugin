import type { Metrics as UptimeMetrics } from './metrics.js';

/** Reads host uptime and load averages. */
export interface Reader {
  readonly read: () => UptimeMetrics;
}
