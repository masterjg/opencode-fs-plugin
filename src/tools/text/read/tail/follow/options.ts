/** Resolved follow poll options for tail follow mode. */
export interface TailFollowOptions {
  readonly intervalMs: number;
  readonly maxBytes: number;
  readonly timeoutMs: number;
}
