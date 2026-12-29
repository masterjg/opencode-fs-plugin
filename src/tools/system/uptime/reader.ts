import type { UptimeMetrics } from './metrics.js';

/** Reads host uptime and load averages. */
export interface UptimeReader {
  readonly read: () => UptimeMetrics;
}
