import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Network host and external path approvals tracked for one command call.
 */
export class Approvals {
  private readonly approvedEntries: ApprovedPath[] = [];

  private readonly gate: Ro<PermissionGate>;

  private readonly resourcesList: string[] = [];

  /**
   * Creates the approvals instance.
   *
   * @param gate The gate input.
   * @param entries The entries input.
   */
  public constructor(gate: Ro<PermissionGate>, entries: readonly Ro<ApprovedPath>[] = []) {
    this.gate = gate;
    this.approve(entries);
  }

  /**
   * Gets the approved value.
   *
   * @returns The resulting value.
   */
  public get approved(): readonly Ro<ApprovedPath>[] {
    return this.approvedEntries.map((entry: ApprovedPath): ApprovedPath => ({ full: entry.full }));
  }

  /**
   * Gets the resources value.
   *
   * @returns The resulting value.
   */
  public get resources(): readonly string[] {
    return [...this.resourcesList];
  }

  /**
   * Handles the approve operation.
   *
   * @param entries The entries input.
   */
  public approve(entries: readonly Ro<ApprovedPath>[]): void {
    for (const entry of entries) {
      if (!this.approvedEntries.some(
        (existing: ApprovedPath): boolean => existing.full === entry.full,
      )) {
        this.approvedEntries.push({ full: entry.full });
      }
    }
  }

  /**
   * Asserts the configured value.
   *
   * @param resource The resource input.
   */
  public async assert(resource: string): Promise<void> {
    await this.gate.assertTrusted([resource]);
    if (!this.resourcesList.includes(resource)) {
      this.resourcesList.push(resource);
    }
  }
}
