import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/readonly/ro.js';

/** Network host and external path approvals tracked for one command call. */
export class Approvals {
  private readonly approvedEntries: ApprovedPath[] = [];

  private readonly gate: Ro<PermissionGate>;

  private readonly resourcesList: string[] = [];

  public constructor(gate: Ro<PermissionGate>, entries: readonly Ro<ApprovedPath>[] = []) {
    this.gate = gate;
    this.approve(entries);
  }

  public get approved(): readonly Ro<ApprovedPath>[] {
    return this.approvedEntries.map((entry: ApprovedPath): ApprovedPath => ({ full: entry.full }));
  }

  public get resources(): readonly string[] {
    return [...this.resourcesList];
  }

  public approve(entries: readonly Ro<ApprovedPath>[]): void {
    for (const entry of entries) {
      if (!this.approvedEntries.some(
        (existing: ApprovedPath): boolean => existing.full === entry.full,
      )) {
        this.approvedEntries.push({ full: entry.full });
      }
    }
  }

  public async assert(resource: string): Promise<void> {
    await this.gate.assertTrusted([resource]);
    if (!this.resourcesList.includes(resource)) {
      this.resourcesList.push(resource);
    }
  }
}
