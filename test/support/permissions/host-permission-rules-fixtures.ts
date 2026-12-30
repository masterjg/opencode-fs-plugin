import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Candidate as PermissionRuleCandidate } from '@/core/permissions/rule/candidate.js';

const CONTEXT: PermissionContext = {
  agent: 'a',
  id: 'i',
  messageID: 'm',
  sessionID: 's',
};

/**
 * Handles the rule operation.
 *
 * @param effect The effect input.
 * @param resource The resource input.
 * @returns The resulting value.
 */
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

/**
 * Shared host permission rules reader fixtures.
 */
export const hostPermissionRulesFixtures = {
  context: CONTEXT,
  mixedRules: MIXED_RULES,
  sessionRules: SESSION_RULES,
  validAgentRules: VALID_AGENT_RULES,
};
