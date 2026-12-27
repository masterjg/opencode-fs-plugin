/** Optional options for the `gzip` tool. */
export interface GzipOptions {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly level?: number;
  readonly stdout?: boolean;
}
