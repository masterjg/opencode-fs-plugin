/** Input for the du tool. */
export interface DuInput {
  readonly all?: boolean;
  readonly follow?: boolean;
  readonly human?: boolean;
  readonly maxDepth?: number;
  readonly oneFileSystem?: boolean;
  readonly paths?: readonly string[];
  readonly summarize?: boolean;
  readonly total?: boolean;
}
