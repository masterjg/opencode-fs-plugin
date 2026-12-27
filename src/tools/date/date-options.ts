/** Normalized date output options. */
export interface DateOptions {
  readonly format: 'date' | 'iso' | 'rfc' | 'unix';
  readonly utc: boolean;
}
