import type { UptimeMetrics } from './uptime-metrics.js';

/** Reads host uptime and load averages. */
export interface UptimeReader {
  readonly read: () => UptimeMetrics;
}
