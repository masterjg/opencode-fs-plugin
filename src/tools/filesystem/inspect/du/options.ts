/**
 * Resolved du flag options with defaults applied.
 */
export interface Options {
  readonly all: boolean;
  readonly follow: boolean;
  readonly human: boolean;
  readonly maxDepth?: number;
  readonly oneFileSystem: boolean;
  readonly summarize: boolean;
  readonly total: boolean;
}
