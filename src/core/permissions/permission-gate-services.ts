import type { PermissionAssert } from './permission-assert.js';
import type { PermissionRulesReader } from './permission-rules-reader.js';
import type { ProjectRootLocator } from '../sandbox/project-root-locator.js';

/** Collaborators required by a host-permission gate. */
export interface PermissionGateServices {
  readonly assertPermission: PermissionAssert;
  readonly projectRootLocator: ProjectRootLocator;
  readonly rulesReader?: PermissionRulesReader;
  readonly sandboxResource: (full: string) => string;
}
