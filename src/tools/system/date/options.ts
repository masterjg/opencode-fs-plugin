/**
 * Normalized date output options.
 */
export interface Options {
  readonly format: 'date' | 'iso' | 'rfc' | 'unix';
  readonly utc: boolean;
}
