import type { IdentityGroup } from './group.js';

/** Resolved POSIX identity state for the current process. */
export interface IdentityState {
  readonly gid: number;
  readonly group: string;
  readonly groups: readonly IdentityGroup[];
  readonly uid: number;
  readonly user: string;
}
