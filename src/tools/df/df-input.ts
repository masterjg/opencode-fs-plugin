/** Input for the df tool. */
export interface DfInput {
  readonly all?: boolean;
  readonly human?: boolean;
  readonly inodes?: boolean;
  readonly paths?: readonly string[];
  readonly printType?: boolean;
}
