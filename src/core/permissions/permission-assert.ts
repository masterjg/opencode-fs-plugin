import type { PermissionAssertInput } from './permission-assert-input.js';
import type { Ro } from '../support/readonly/ro.js';

/** Adapter boundary that prompts or rejects through the OpenCode host. */
export interface PermissionAssert {
  assert: (request: Ro<PermissionAssertInput>) => Promise<void>;
}
