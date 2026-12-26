import type { PermissionContext } from '@/core/permissions/permission-context.js';
import type { PermissionRules } from '@/core/permissions/permission-rules.js';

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

/** Shared permission gate caller identity and expected rules. */
export const permissionGateDefaults = {
  context: CONTEXT,
  expectedRules: EXPECTED_RULES,
};
