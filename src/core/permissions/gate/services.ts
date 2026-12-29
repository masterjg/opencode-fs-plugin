import type { Assert as PermissionAssert } from '../assert.js';
import type { Reader as PermissionRulesReader } from '../rule/reader.js';
import type { ProjectRootLocator } from '../../sandbox/workspace/project-root-locator.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Collaborators shared by host-backed permission gate instances. */
export class Services {
  public readonly assertPermission: Ro<PermissionAssert>;

  public readonly projectRootLocator: ProjectRootLocator;

  public readonly rulesReader: Ro<PermissionRulesReader> | undefined;

  public readonly sandboxResource: (full: string) => string;

  public constructor(
    assertPermission: Ro<PermissionAssert>,
    projectRootLocator: ProjectRootLocator,
    sandboxResource: (full: string) => string,
    rulesReader?: Ro<PermissionRulesReader>,
  ) {
    this.assertPermission = assertPermission;
    this.projectRootLocator = projectRootLocator;
    this.sandboxResource = sandboxResource;
    this.rulesReader = rulesReader;
  }
}
