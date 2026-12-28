
/** Input for the `unzip` tool. */
export interface UnzipInput {
  readonly archive: string;
  readonly directory?: string;
  readonly mode?: 'extract' | 'list';
  readonly noOverwrite?: boolean;
  readonly overwrite?: boolean;
}
