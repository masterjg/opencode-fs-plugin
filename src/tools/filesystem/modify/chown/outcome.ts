/**
 * Summary metadata returned by the chown tool.
 */
export interface Outcome {
  readonly changed: number;
  readonly gid: number | null;
  readonly uid: number | null;
}
