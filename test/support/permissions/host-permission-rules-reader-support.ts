import { FIVE } from '@/core/support/numbers/five.js';
import { HostPermissionRulesReader } from '@/core/permissions/host-permission-rules-reader.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PermissionContext } from '@/core/permissions/permission-context.js';
import type { PermissionRule } from '@/core/permissions/permission-rule.js';
import type { PermissionRules } from '@/core/permissions/permission-rules.js';
import type { Ro } from '@/core/support/readonly/ro.js';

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
const MIXED_RULES: readonly unknown[] = [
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
      get: async (input: Ro<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> => {
        await Promise.resolve();
        calls.push(`agent:${JSON.stringify(input)}`);
        return { data: { permissions: MIXED_RULES } };
      },
    },
    location: { directory: '/workspace' },
    session: {
      get: async (input: Ro<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> => {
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
  readonly inputs: readonly Ro<Record<string, unknown>>[];
  readonly rules: PermissionRules;
}> => {
  const inputs: Ro<Record<string, unknown>>[] = [];
  const agent = {
    get: async (input: Ro<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> => {
      await Promise.resolve();
      inputs.push(input);
      return { data: FIVE, permissions: SESSION_RULES };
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

const readMalformed = async (): Promise<{
  readonly malformedRules: PermissionRules;
  readonly nullRules: PermissionRules;
  readonly rejectedRules: PermissionRules;
}> => {
  const malformed = {
    agent: null,
    session: { get: ONE },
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
