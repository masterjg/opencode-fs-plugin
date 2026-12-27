/** Summary metadata returned by the chown tool. */
export interface ChownOutcome {
  readonly changed: number;
  readonly gid: number | null;
  readonly uid: number | null;
}
