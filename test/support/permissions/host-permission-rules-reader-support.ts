import type { AgentInfoQuery } from '@/core/permissions/agent-info-query.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { PermissionRulesReader as HostPermissionRulesReader } from '@/core/permissions/host/permission-rules-reader.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { InfoSnapshot as PermissionInfoSnapshot } from '@/core/permissions/info-snapshot.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Candidate as PermissionRuleCandidate } from '@/core/permissions/rule/candidate.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';

const CONTEXT: PermissionContext = {
  agent: 'a',
  id: 'i',
  messageID: 'm',
  sessionID: 's',
};

const rule = (effect: PermissionRule['effect'], resource: string): PermissionRule => ({
  action: 'external_directory',
  effect,
  resource,
});

const SESSION_RULES: readonly PermissionRule[] = [rule('allow', '/tmp/s/**')];
const VALID_AGENT_RULES: readonly PermissionRule[] = [
  rule('allow', '/tmp/a/**'),
  rule('ask', '/tmp/b/**'),
  rule('deny', '/tmp/c/**'),
];
const MIXED_RULES: readonly (PermissionRuleCandidate | null)[] = [
  ...VALID_AGENT_RULES,
  null,
  {},
  { action: 'x' },
  { action: 'x', resource: 'r' },
  {
    action: 'x',
    effect: 'maybe',
    resource: 'r',
  },
];

const readWithLocation = async (): Promise<{
  readonly calls: readonly string[];
  readonly rules: PermissionRules;
}> => {
  const calls: string[] = [];
  const sources = {
    agent: {
      get: async (input: unknown): Promise<PermissionInfoSnapshot> => {
        await Promise.resolve();
        calls.push(`agent:${JSON.stringify(input)}`);
        return { data: { permissions: MIXED_RULES } };
      },
    },
    location: { directory: '/workspace' },
    session: {
      get: async (input: unknown): Promise<PermissionInfoSnapshot> => {
        await Promise.resolve();
        calls.push(`session:${JSON.stringify(input)}`);
        return { permissions: SESSION_RULES };
      },
    },
  };
  const rules: PermissionRules = await new HostPermissionRulesReader(sources).read(CONTEXT);
  return { calls, rules };
};

const readWithoutLocation = async (): Promise<{
  readonly empty: PermissionRules;
  readonly inputs: readonly AgentInfoQuery[];
  readonly rules: PermissionRules;
}> => {
  const inputs: AgentInfoQuery[] = [];
  const agent = {
    get: async (input: AgentInfoQuery): Promise<PermissionInfoSnapshot> => {
      await Promise.resolve();
      inputs.push(input);
      return { data: null, permissions: SESSION_RULES };
    },
  };
  const rules: PermissionRules = await new HostPermissionRulesReader({ agent }).read(CONTEXT);
  const empty: PermissionRules = await new HostPermissionRulesReader({}).read(CONTEXT);
  return {
    empty,
    inputs,
    rules,
  };
};

const malformedSession = (): SessionInfoSource => {
  const source: SessionInfoSource = {
    get: async (): Promise<null> => {
      await Promise.resolve();
      return null;
    },
  };
  Reflect.set(
    source,
    'get',
    Digits.one,
  );
  return source;
};

const readMalformed = async (): Promise<{
  readonly malformedRules: PermissionRules;
  readonly nullRules: PermissionRules;
  readonly rejectedRules: PermissionRules;
}> => {
  const malformed = {
    agent: null,
    session: malformedSession(),
  };
  const nullResult = {
    get: async (): Promise<null> => {
      await Promise.resolve();
      return null;
    },
  };
  const rejecting = {
    get: async (): Promise<never> => await Promise.reject(new Error('unavailable')),
  };
  const malformedRules: PermissionRules = await new HostPermissionRulesReader(malformed).read(CONTEXT);
  const nullRules: PermissionRules = await new HostPermissionRulesReader({ agent: nullResult }).read(CONTEXT);
  const rejectedRules: PermissionRules = await new HostPermissionRulesReader({ session: rejecting }).read(CONTEXT);
  return {
    malformedRules,
    nullRules,
    rejectedRules,
  };
};

/** Shared host permission rules reader fixtures. */
export const hostPermissionRulesReaderSupport = {
  readMalformed,
  readWithLocation,
  readWithoutLocation,
  rules: {
    agent: VALID_AGENT_RULES,
    session: SESSION_RULES,
  },
};
