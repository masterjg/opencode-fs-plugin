/** Optional options for the `zip` tool. */
export interface ZipOptions {
  readonly input?: string;
  readonly level?: number;
  readonly member?: string;
}
