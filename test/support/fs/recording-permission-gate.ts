import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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
