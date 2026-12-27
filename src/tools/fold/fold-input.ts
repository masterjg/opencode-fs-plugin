/** Input for the fold tool. */
export interface FoldInput {
  readonly paths?: readonly string[];
  readonly spaces?: boolean;
  readonly width?: number;
}
