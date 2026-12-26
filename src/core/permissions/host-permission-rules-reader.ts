import { NO_VALUE } from '../support/absent/no-value.js';
import { ONE } from '../support/numbers/one.js';
import type { PermissionContext } from './permission-context.js';
import type { PermissionRule } from './permission-rule.js';
import type { PermissionRules } from './permission-rules.js';
import type { PermissionRuleSources } from './permission-rule-sources.js';
import type { PermissionRulesReader } from './permission-rules-reader.js';
import type { Ro } from '../support/readonly/ro.js';
import { ZERO } from '../support/numbers/zero.js';

type InfoRecord = Record<string, unknown>;

interface PermissionSource {
  readonly get: (input: Ro<InfoRecord>) => Promise<unknown>;
}

/** Reads and validates effective rules from host agent and session sources. */
export class HostPermissionRulesReader implements PermissionRulesReader {
  private readonly sources: Ro<PermissionRuleSources>;

  public constructor(sources: Ro<PermissionRuleSources>) {
    this.sources = sources;
  }

  private static isEffect(value: unknown): boolean {
    return value === 'allow' || value === 'ask' || value === 'deny';
  }

  private static isPermissionRule(value: unknown): value is PermissionRule {
    return HostPermissionRulesReader.isRecord(value)
      && typeof value.action === 'string'
      && typeof value.resource === 'string'
      && HostPermissionRulesReader.isEffect(value.effect);
  }

  private static isRecord(value: unknown): value is InfoRecord {
    return typeof value === 'object' && value !== null;
  }

  private static isSource(value: unknown): value is PermissionSource {
    if (!HostPermissionRulesReader.isRecord(value)) {
      return false;
    }
    return typeof value.get === 'function';
  }

  private static async readSource(
    source: unknown,
    input: Ro<InfoRecord>,
  ): Promise<InfoRecord | undefined> {
    if (!HostPermissionRulesReader.isSource(source)) {
      return NO_VALUE;
    }
    try {
      const result: unknown = await source.get(input);
      if (!HostPermissionRulesReader.isRecord(result)) {
        return NO_VALUE;
      }
      return HostPermissionRulesReader.isRecord(result.data) ? result.data : result;
    } catch {
      return NO_VALUE;
    }
  }

  private static rulesOf(value: unknown): PermissionRules {
    return Array.isArray(value)
      ? value.filter(
        (entry: unknown): entry is PermissionRule => HostPermissionRulesReader.isPermissionRule(entry),
      )
      : [];
  }

  public async read(identity: Ro<PermissionContext>): Promise<PermissionRules> {
    const results: readonly (InfoRecord | undefined)[] = await Promise.all([
      HostPermissionRulesReader.readSource(this.sources.agent, this.agentInput(identity.agent)),
      HostPermissionRulesReader.readSource(
        this.sources.session,
        { sessionID: identity.sessionID },
      ),
    ]);
    const agent: InfoRecord | undefined = results[ZERO];
    const session: InfoRecord | undefined = results[ONE];
    return [
      ...HostPermissionRulesReader.rulesOf(agent?.permissions),
      ...HostPermissionRulesReader.rulesOf(session?.permissions),
    ];
  }

  private agentInput(agent: string): Ro<InfoRecord> {
    const location: Ro<{ readonly directory: string }> | undefined = this.sources.location;
    return typeof location === 'undefined'
      ? { agentID: agent }
      : { agentID: agent, location: { directory: location.directory } };
  }
}
