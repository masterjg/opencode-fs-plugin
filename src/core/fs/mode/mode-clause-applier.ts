/** Applies one symbolic mode clause to the current permission value. */
export interface ModeClauseApplier {
  readonly apply: (
    clause: string,
    result: number,
    isDirectory: boolean,
    umask: number,
    mode: string,
  ) => number;
}
