import type { ApprovedPath } from './approved-path.js';
import type { NetworkApprovalFactory } from './network-approval-factory.js';
import type { NetworkApprovals } from './network-approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Tracks network host assertions and approved external paths for one command run. */
export class CreateNetworkApprovals implements NetworkApprovalFactory {
  private readonly emptyApproved: readonly ApprovedPath[] = [];

  private readonly emptyResources: readonly string[] = [];

  public create(ctx: Ro<RunContext>): NetworkApprovals {
    const resources: string[] = [...this.emptyResources];
    const approved: ApprovedPath[] = [...this.emptyApproved];
    return {
      approve: (entries: readonly Ro<ApprovedPath>[]): void => {
        for (const entry of entries) {
          if (!approved.some((existing: Ro<ApprovedPath>): boolean => existing.full === entry.full)) {
            approved.push({ full: entry.full });
          }
        }
      },
      approved,
      assert: async (resource: string): Promise<void> => {
        await ctx.permission.assertTrusted([resource]);
        if (!resources.includes(resource)) {
          resources.push(resource);
        }
      },
      resources,
    };
  }
}
