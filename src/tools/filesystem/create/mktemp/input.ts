/**
 * Input for the `mktemp` tool.
 */
export interface Input {
  readonly directory?: boolean;
  readonly suffix?: string;
  readonly template?: string;
  readonly tmpdir?: string;
}
