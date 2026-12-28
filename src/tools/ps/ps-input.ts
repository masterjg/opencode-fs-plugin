
/** Validated input for the ps tool. */
export interface PsInput {
  readonly command?: string;
  readonly format?: 'json' | 'table';
  readonly limit?: number;
  readonly noHeader?: boolean;
  readonly pids?: readonly number[];
  readonly sortBy?: 'pid' | 'rss' | 'start';
  readonly user?: string;
}
