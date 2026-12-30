/**
 * Uptime seconds and load averages reported by the host.
 */
export interface Metrics {
  readonly load: readonly number[];
  readonly seconds: number;
}
