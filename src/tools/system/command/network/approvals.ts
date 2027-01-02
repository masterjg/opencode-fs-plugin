import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import { GlobPatternMatcher } from '@/core/permissions/wildcard/glob-pattern-matcher.js';
import type { PendingAsks } from '@/core/contracts/pending-asks.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TurnDecisionCache } from '@/tools/system/command/approval/turn-decision-cache.js';

const GENERIC_ACTION = '*';

const NETWORK_ACTION = 'fs_command_network';

const NETWORK_DECISION_KIND = 'network';

const ALLOWED: boolean = true;

interface NetworkApprovalsContext {
  readonly messageID?: string | undefined;
  readonly pendingAsks?: Ro<PendingAsks> | undefined;
  readonly sessionID?: string | undefined;
  readonly signal?: Ro<AbortSignal> | undefined;
}

/**
 * Network host and external path approvals tracked for one command call.
 */
export class Approvals {
  private readonly approvedEntries: ApprovedPath[] = [];

  private readonly gate: Ro<PermissionGate>;

  private readonly globMatcher: GlobPatternMatcher = new GlobPatternMatcher();

  private readonly messageID: string | undefined;

  private readonly pendingAsks: Ro<PendingAsks> | undefined;

  private readonly resourcesList: string[] = [];

  private readonly sessionID: string | undefined;

  private readonly signal: Ro<AbortSignal> | undefined;

  /**
   * Creates the approvals instance.
   *
   * @param gate The gate input.
   * @param entries The entries input.
   * @param context The context input.
   */
  public constructor(
    gate: Ro<PermissionGate>,
    entries: readonly Ro<ApprovedPath>[] = [],
    context?: Ro<NetworkApprovalsContext>,
  ) {
    this.gate = gate;
    this.signal = context?.signal;
    this.sessionID = context?.sessionID;
    this.messageID = context?.messageID;
    this.pendingAsks = context?.pendingAsks;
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
    await this.assertResource(resource);
    if (!this.resourcesList.includes(resource)) {
      this.resourcesList.push(resource);
    }
  }

  /**
   * Asserts one host through the gate, abandoning the wait only when the
   * call signal aborts (user interrupt); there is no timer on the ask.
   *
   * @param resource The resource input.
   */
  private async assertGate(resource: string): Promise<void> {
    const assertion: Promise<void> = typeof this.pendingAsks === 'undefined'
      ? this.gate.assertTrusted([resource])
      : this.pendingAsks.run(async (): Promise<void> => {
        await this.gate.assertTrusted([resource]);
      });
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
   * Asserts one host, reusing the settled whole-turn outcome when session
   * and message identity are present so repeat calls in the same turn do
   * not consult the gate again; allows and denials are both cached.
   *
   * @param resource The resource input.
   */
  private async assertResource(resource: string): Promise<void> {
    if (typeof this.sessionID === 'undefined' || typeof this.messageID === 'undefined') {
      if (await this.needsAssertion(resource)) {
        await this.assertGate(resource);
      }
      return;
    }
    const messageID: string = this.messageID;
    const sessionID: string = this.sessionID;
    await TurnDecisionCache.fetchOutcome(
      sessionID,
      messageID,
      NETWORK_DECISION_KIND,
      resource,
      async (): Promise<boolean> => {
        if (await this.needsAssertion(resource)) {
          await this.assertGate(resource);
        }
        return ALLOWED;
      },
    );
  }

  /**
   * Whether one rule governs this host, matching action and resource globs.
   * Generic catch-all rules (action `*`) are not networking permissions and
   * never govern a host; only patterns targeting the network action count.
   *
   * @param rule The rule input.
   * @param resource The resource input.
   * @returns True when the rule matches.
   */
  private matchesNetwork(rule: Ro<PermissionRule>, resource: string): boolean {
    return rule.action !== GENERIC_ACTION
      && this.globMatcher.matches(rule.action, NETWORK_ACTION)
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
