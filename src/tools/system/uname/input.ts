
/** Input for the `uname` tool. */
export interface UnameInput {
  readonly kernel?: boolean;
  readonly machine?: boolean;
  readonly nodename?: boolean;
  readonly release?: boolean;
  readonly version?: boolean;
}
