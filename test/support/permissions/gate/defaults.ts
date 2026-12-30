import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';

const CONTEXT: PermissionContext = {
  agent: 'a',
  id: 'i',
  messageID: 'm',
  sessionID: 's',
};

const EXPECTED_RULES: PermissionRules = [
  {
    action: 'fs_command',
    effect: 'allow',
    resource: '/tmp/a/**',
  },
];

/**
 * Shared permission gate caller identity and expected rules.
 */
export const defaults = {
  context: CONTEXT,
  expectedRules: EXPECTED_RULES,
};
