
/**
 * Input for the `date` tool.
 */
export interface Input {
  readonly format?: 'date' | 'iso' | 'rfc' | 'unix';
  readonly utc?: boolean;
  readonly value?: string;
}
