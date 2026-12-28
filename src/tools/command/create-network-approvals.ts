import type { ApprovedPath } from './approved-path.js';
import type { NetworkApprovalFactory } from './network-approval-factory.js';
import type { NetworkApprovals } from './network-approvals.js';
import type { PermissionGate } from '@/core/permissions/permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Tracks network host assertions and approved external paths for one command run. */
export class CreateNetworkApprovals implements NetworkApprovalFactory {
  private readonly emptyApproved: readonly ApprovedPath[] = [];

  private readonly emptyResources: readonly string[] = [];

  public create(ctx: Ro<RunContext>): NetworkApprovals {
    const network: Ro<PermissionGate> = ctx.permissionFor('fs_command_network');
    const resources: string[] = [...this.emptyResources];
    const approved: ApprovedPath[] = [...this.emptyApproved];
    return {
      approve: (entries: readonly Ro<ApprovedPath>[]): void => {
        entries.forEach((entry: Ro<ApprovedPath>): void => {
          const exists: boolean = approved.some(
            (existing: Ro<ApprovedPath>): boolean => existing.full === entry.full,
          );
          if (!exists) {
            approved.push({ full: entry.full });
          }
        });
      },
      approved,
      assert: async (resource: string): Promise<void> => {
        await network.assertTrusted([resource]);
        if (!resources.includes(resource)) {
          resources.push(resource);
        }
      },
      resources,
    };
  }
}
