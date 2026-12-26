import { ONE } from '@/core/support/numbers/one.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { PermissionGate } from '@/core/permissions/permission-gate.js';
import type { PermissionRules } from '@/core/permissions/permission-rules.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Permission gate double recording assertion entries and calls. */
export class RecordingPermissionGate implements PermissionGate {
  public readonly requests: (readonly Ro<PermissionEntry>[])[] = [];

  public rulesCalls: number = ZERO;

  public readonly trusted: (readonly string[])[] = [];

  public async assert(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await Promise.resolve();
    this.requests.push(entries.map(
      (entry: Ro<PermissionEntry>): Ro<PermissionEntry> => ({ ...entry }),
    ));
  }

  public async assertExternal(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await this.assert(entries);
  }

  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await Promise.resolve();
    this.trusted.push([...resources]);
  }

  public async rules(): Promise<PermissionRules> {
    await Promise.resolve();
    this.rulesCalls += ONE;
    return [];
  }
}
