/** Optional configuration for constructing a job manager. */
export interface JobManagerOptions {
  readonly dir?: string;
  readonly limit?: number;
  readonly maxResultBytes?: number;
  readonly now?: () => number;
  readonly retainedLimit?: number;
  readonly ttlMs?: number;
}
