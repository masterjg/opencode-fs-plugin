/** Resolved admission, retention, and timing limits for one job manager. */
export interface JobLimits {
  readonly limit: number;
  readonly maxResultBytes: number;
  readonly now: () => number;
  readonly retainedLimit: number;
  readonly ttlMs: number;
}
