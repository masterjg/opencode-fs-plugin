/** Input for the `trash` tool. */
export interface TrashInput {
  readonly force?: boolean;
  readonly paths: readonly string[];
}
