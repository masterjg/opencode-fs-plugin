import type { Reader as BasePermissionRulesReader } from '@/core/permissions/rule/reader.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Sources as PermissionRuleSources } from '@/core/permissions/rule/sources.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

type InfoRecord = Record<string, unknown>;

interface PermissionSource {
  readonly get: (input: Ro<InfoRecord>) => Promise<unknown>;
}

/**
 * Reads and validates effective rules from host agent and session sources.
 */
export class PermissionRulesReader implements BasePermissionRulesReader {
  private readonly sources: Ro<PermissionRuleSources>;

  /**
   * Creates the permission rules reader instance.
   *
   * @param sources The sources input.
   */
  public constructor(sources: Ro<PermissionRuleSources>) {
    this.sources = sources;
  }

  /**
   * Checks the effect condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isEffect(value: unknown): boolean {
    return value === 'allow' || value === 'ask' || value === 'deny';
  }

  /**
   * Checks the permission rule condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isPermissionRule(value: unknown): value is PermissionRule {
    return PermissionRulesReader.isRecord(value)
      && typeof value.action === 'string'
      && typeof value.resource === 'string'
      && PermissionRulesReader.isEffect(value.effect);
  }

  /**
   * Checks the record condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isRecord(value: unknown): value is InfoRecord {
    return typeof value === 'object' && value !== null;
  }

  /**
   * Checks the source condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isSource(value: unknown): value is PermissionSource {
    if (!PermissionRulesReader.isRecord(value)) {
      return false;
    }
    return typeof value.get === 'function';
  }

  /**
   * Reads the source.
   *
   * @param source The source input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static async readSource(
    source: unknown,
    input: Ro<InfoRecord>,
  ): Promise<InfoRecord | undefined> {
    if (!PermissionRulesReader.isSource(source)) {
      return NO_VALUE;
    }
    try {
      const result: unknown = await source.get(input);
      if (!PermissionRulesReader.isRecord(result)) {
        return NO_VALUE;
      }
      return PermissionRulesReader.isRecord(result.data) ? result.data : result;
    } catch {
      return NO_VALUE;
    }
  }

  /**
   * Handles the rules of operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static rulesOf(value: unknown): PermissionRules {
    return Array.isArray(value)
      ? value.filter(
        (entry: unknown): entry is PermissionRule => PermissionRulesReader.isPermissionRule(entry),
      )
      : [];
  }

  /**
   * Reads the configured value.
   *
   * @param identity The identity input.
   * @returns The resulting value.
   */
  public async read(identity: Ro<PermissionContext>): Promise<PermissionRules> {
    const results: readonly (InfoRecord | undefined)[] = await Promise.all([
      PermissionRulesReader.readSource(this.sources.agent, this.agentInput(identity.agent)),
      PermissionRulesReader.readSource(
        this.sources.session,
        { sessionID: identity.sessionID },
      ),
    ]);
    const agent: InfoRecord | undefined = results[SequenceIndexes.first];
    const session: InfoRecord | undefined = results[SequenceIndexes.next];
    return [
      ...PermissionRulesReader.rulesOf(agent?.permissions),
      ...PermissionRulesReader.rulesOf(session?.permissions),
    ];
  }

  /**
   * Handles the agent input operation.
   *
   * @param agent The agent argument.
   * @returns The resulting value.
   */
  private agentInput(agent: string): Ro<InfoRecord> {
    const location: Ro<{ readonly directory: string }> | undefined = this.sources.location;
    return typeof location === 'undefined'
      ? { agentID: agent }
      : { agentID: agent, location: { directory: location.directory } };
  }
}
