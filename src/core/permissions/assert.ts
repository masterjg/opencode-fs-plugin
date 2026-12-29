import type { AssertInput as PermissionAssertInput } from './assert-input.js';
import type { Ro } from '../support/readonly/ro.js';

/** Adapter boundary that prompts or rejects through the OpenCode host. */
export interface Assert {
  assert: (request: Ro<PermissionAssertInput>) => Promise<void>;
}
