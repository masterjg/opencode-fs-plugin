/** Input for the `file` tool. */
export interface FileInput {
  readonly mime?: boolean;
  readonly paths: readonly string[];
}
