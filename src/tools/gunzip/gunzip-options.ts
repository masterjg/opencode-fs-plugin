/** Optional options for the `gunzip` tool. */
export interface GunzipOptions {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly stdout?: boolean;
  readonly suffix?: string;
}
