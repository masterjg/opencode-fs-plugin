
/** Input for the `date` tool. */
export interface DateInput {
  readonly format?: 'date' | 'iso' | 'rfc' | 'unix';
  readonly utc?: boolean;
  readonly value?: string;
}
