import type { ApprovedPath } from './approved-path.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Network host and external path approvals tracked for one command call. */
export interface NetworkApprovals {
  readonly approve: (entries: readonly Ro<ApprovedPath>[]) => void;
  readonly approved: readonly Ro<ApprovedPath>[];
  readonly assert: (resource: string) => Promise<void>;
  readonly resources: readonly string[];
}
