
/** Input for the `mktemp` tool. */
export interface MktempInput {
  readonly directory?: boolean;
  readonly suffix?: string;
  readonly template?: string;
  readonly tmpdir?: string;
}
