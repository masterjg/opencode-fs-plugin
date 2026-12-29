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

/** Reads and validates effective rules from host agent and session sources. */
export class PermissionRulesReader implements BasePermissionRulesReader {
  private readonly sources: Ro<PermissionRuleSources>;

  public constructor(sources: Ro<PermissionRuleSources>) {
    this.sources = sources;
  }

  private static isEffect(value: unknown): boolean {
    return value === 'allow' || value === 'ask' || value === 'deny';
  }

  private static isPermissionRule(value: unknown): value is PermissionRule {
    return PermissionRulesReader.isRecord(value)
      && typeof value.action === 'string'
      && typeof value.resource === 'string'
      && PermissionRulesReader.isEffect(value.effect);
  }

  private static isRecord(value: unknown): value is InfoRecord {
    return typeof value === 'object' && value !== null;
  }

  private static isSource(value: unknown): value is PermissionSource {
    if (!PermissionRulesReader.isRecord(value)) {
      return false;
    }
    return typeof value.get === 'function';
  }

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

  private static rulesOf(value: unknown): PermissionRules {
    return Array.isArray(value)
      ? value.filter(
        (entry: unknown): entry is PermissionRule => PermissionRulesReader.isPermissionRule(entry),
      )
      : [];
  }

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

  private agentInput(agent: string): Ro<InfoRecord> {
    const location: Ro<{ readonly directory: string }> | undefined = this.sources.location;
    return typeof location === 'undefined'
      ? { agentID: agent }
      : { agentID: agent, location: { directory: location.directory } };
  }
}
