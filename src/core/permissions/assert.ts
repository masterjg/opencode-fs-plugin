import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Adapter boundary that prompts or rejects through the OpenCode host.
 */
export interface Assert {
  assert: (request: Ro<PermissionAssertInput>) => Promise<void>;
}
