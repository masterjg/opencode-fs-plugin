import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import { RecordingCounts } from '@support/recording-counts.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Permission gate double recording assertion entries and calls.
 */
export class RecordingPermissionGate implements PermissionGate {
  public rejectExternal: boolean = false;

  public readonly requests: (readonly Ro<PermissionEntry>[])[] = [];

  public rulesCalls: number = RecordingCounts.initial;

  public readonly trusted: (readonly string[])[] = [];

  /**
   * Asserts the configured value.
   *
   * @param entries The entries input.
   */
  public async assert(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await Promise.resolve();
    this.requests.push(entries.map(
      (entry: Ro<PermissionEntry>): Ro<PermissionEntry> => ({ ...entry }),
    ));
  }

  /**
   * Asserts the external.
   *
   * @param entries The entries input.
   */
  public async assertExternal(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await this.assert(entries);
    if (this.rejectExternal) {
      throw new Error('denied');
    }
  }

  /**
   * Asserts the trusted.
   *
   * @param resources The resources input.
   */
  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await Promise.resolve();
    this.trusted.push([...resources]);
  }

  /**
   * Handles the rules operation.
   *
   * @returns The resulting value.
   */
  public async rules(): Promise<PermissionRules> {
    await Promise.resolve();
    this.rulesCalls += RecordingCounts.perEvent;
    return [];
  }
}
