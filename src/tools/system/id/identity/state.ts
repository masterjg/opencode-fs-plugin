import type { Group as IdentityGroup } from '@/tools/system/id/identity/group.js';

/**
 * Resolved POSIX identity state for the current process.
 */
export interface State {
  readonly gid: number;
  readonly group: string;
  readonly groups: readonly IdentityGroup[];
  readonly uid: number;
  readonly user: string;
}
