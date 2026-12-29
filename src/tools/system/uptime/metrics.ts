/** Uptime seconds and load averages reported by the host. */
export interface UptimeMetrics {
  readonly load: readonly number[];
  readonly seconds: number;
}
