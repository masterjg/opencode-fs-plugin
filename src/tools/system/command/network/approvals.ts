import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import { GlobPatternMatcher } from '@/core/permissions/wildcard/glob-pattern-matcher.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const NETWORK_ACTION = 'fs_command_network';

/**
 * Network host and external path approvals tracked for one command call.
 */
export class Approvals {
  private readonly approvedEntries: ApprovedPath[] = [];

  private readonly gate: Ro<PermissionGate>;

  private readonly globMatcher: GlobPatternMatcher = new GlobPatternMatcher();

  private readonly resourcesList: string[] = [];

  private readonly signal: Ro<AbortSignal> | undefined;

  /**
   * Creates the approvals instance.
   *
   * @param gate The gate input.
   * @param entries The entries input.
   * @param signal The signal input.
   */
  public constructor(
    gate: Ro<PermissionGate>,
    entries: readonly Ro<ApprovedPath>[] = [],
    signal?: Ro<AbortSignal>,
  ) {
    this.gate = gate;
    this.signal = signal;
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
    if (await this.needsAssertion(resource)) {
      await this.assertGate(resource);
    }
    if (!this.resourcesList.includes(resource)) {
      this.resourcesList.push(resource);
    }
  }

  /**
   * Asserts one host through the gate, abandoning the wait when the call
   * signal aborts so the invocation deadline bounds permission waits.
   *
   * @param resource The resource input.
   */
  private async assertGate(resource: string): Promise<void> {
    const assertion: Promise<void> = this.gate.assertTrusted([resource]);
    if (typeof this.signal === 'undefined') {
      await assertion;
      return;
    }
    const aborted: Promise<never> = AbortPromise.wait(this.signal).then((): never => {
      throw new Error('aborted');
    });
    await Promise.race([assertion, aborted]);
  }

  /**
   * Whether one rule governs this host, matching action and resource globs.
   *
   * @param rule The rule input.
   * @param resource The resource input.
   * @returns True when the rule matches.
   */
  private matchesNetwork(rule: Ro<PermissionRule>, resource: string): boolean {
    return this.globMatcher.matches(rule.action, NETWORK_ACTION)
      && this.globMatcher.matches(rule.resource.toLowerCase(), resource.toLowerCase());
  }

  /**
   * Whether the host must be asserted through the permission gate. The last
   * matching effective rule wins; with no match, or when it allows, the host
   * is allowed by default without an assertion.
   *
   * @param resource The resource input.
   * @returns True when the gate must decide.
   */
  private async needsAssertion(resource: string): Promise<boolean> {
    const rules = await this.gate.rules();
    const matching = rules.filter((rule): boolean => this.matchesNetwork(rule, resource));
    const last: Ro<PermissionRule> | undefined = matching[matching.length + SequenceIndexes.previous];
    return typeof last !== 'undefined' && last.effect !== 'allow';
  }
}
