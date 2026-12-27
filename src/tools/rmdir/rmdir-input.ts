/** Input for the `rmdir` tool. */
export interface RmdirInput {
  readonly ignoreNonEmpty?: boolean;
  readonly parents?: boolean;
  readonly paths: readonly string[];
  readonly verbose?: boolean;
}
