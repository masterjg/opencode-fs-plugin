/** Input for the `truncate` tool. */
export interface TruncateInput {
  readonly noCreate?: boolean;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly reference?: string;
  readonly size?: string;
}
