/** Input for the `touch` tool. */
export interface TouchInput {
  readonly accessOnly?: boolean;
  readonly date?: string;
  readonly modifyOnly?: boolean;
  readonly noCreate?: boolean;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly reference?: string;
  readonly timestamp?: string;
}
