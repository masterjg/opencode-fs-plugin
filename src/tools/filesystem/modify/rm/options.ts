/**
 * Shared options for rm-style recursive removals.
 */
export interface Options {
  readonly dir?: boolean;
  readonly force?: boolean;
  readonly recursive?: boolean;
  readonly verbose?: boolean;
}
