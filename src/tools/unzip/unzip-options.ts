/** Optional options for the `unzip` tool. */
export interface UnzipOptions {
  readonly directory?: string;
  readonly mode?: 'extract' | 'list';
  readonly noOverwrite?: boolean;
  readonly overwrite?: boolean;
}
