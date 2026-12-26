import {
  ALLOW,
  ASK,
  DENY,
  permissionRule,
} from './permission-rules-cases.js';
import { expect, it } from 'vitest';
import {
  FIVE,
  ONE,
} from '../../src/core/numbers.js';
import type {
  PermissionRule,
  PermissionRules,
} from '../../src/core/permissions.js';
import { permissionRulesReader } from '../../src/core/permission-rules.js';
import type { Ro } from '../../src/core/readonly.js';

const IDENTITY = { agent: 'a', sessionID: 's' };
const SESSION_RULES: readonly PermissionRule[] = [permissionRule(ALLOW, '/tmp/s/**')];
const MIXED_RULES: readonly unknown[] = [
  permissionRule(ALLOW, '/tmp/a/**'),
  permissionRule(ASK, '/tmp/b/**'),
  permissionRule(DENY, '/tmp/c/**'),
  null,
  {},
  { action: 'x' },
  {
    action: 'x',
    resource: 'r',
  },
  {
    action: 'x',
    effect: 'maybe',
    resource: 'r',
  },
];
const VALID_AGENT_RULES: readonly PermissionRule[] = [
  permissionRule(ALLOW, '/tmp/a/**'),
  permissionRule(ASK, '/tmp/b/**'),
  permissionRule(DENY, '/tmp/c/**'),
];

it('reads agent and session permission rules with the location', async (): Promise<void> => {
  const calls: string[] = [];
  const sources = {
    agent: {
      get: async (input: Ro<Record<string, unknown>>): Promise<unknown> => {
        await Promise.resolve();
        calls.push(`agent:${JSON.stringify(input)}`);
        return { data: { permissions: MIXED_RULES } };
      },
    },
    location: { directory: '/workspace' },
    session: {
      get: async (input: Ro<Record<string, unknown>>): Promise<unknown> => {
        await Promise.resolve();
        calls.push(`session:${JSON.stringify(input)}`);
        return { permissions: SESSION_RULES };
      },
    },
  };
  const expected: PermissionRules = [...VALID_AGENT_RULES, ...SESSION_RULES];
  expect(await permissionRulesReader(sources)(IDENTITY)).toEqual(expected);
  expect(calls).toEqual([
    'agent:{"agentID":"a","location":{"directory":"/workspace"}}',
    'session:{"sessionID":"s"}',
  ]);
});

it('reads rules without a location and tolerates a non-record data field', async (): Promise<void> => {
  const inputs: unknown[] = [];
  const agent = {
    get: async (input: Ro<Record<string, unknown>>): Promise<unknown> => {
      await Promise.resolve();
      inputs.push(input);
      return {
        data: FIVE,
        permissions: SESSION_RULES,
      };
    },
  };
  expect(await permissionRulesReader({ agent })(IDENTITY)).toEqual(SESSION_RULES);
  expect(inputs).toEqual([{ agentID: 'a' }]);
  expect(await permissionRulesReader({})(IDENTITY)).toEqual([]);
});

it('ignores malformed permission sources and read failures', async (): Promise<void> => {
  const malformed = {
    agent: null,
    session: { get: ONE },
  };
  expect(await permissionRulesReader(malformed)(IDENTITY)).toEqual([]);
  const nullResult = {
    get: async (): Promise<unknown> => {
      await Promise.resolve();
      return null;
    },
  };
  expect(await permissionRulesReader({ agent: nullResult })(IDENTITY)).toEqual([]);
  const rejecting = {
    get: async (): Promise<unknown> => await Promise.reject(new Error('unavailable')),
  };
  expect(await permissionRulesReader({ session: rejecting })(IDENTITY)).toEqual([]);
});
