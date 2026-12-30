import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { Reader as PermissionRulesReader } from '@/core/permissions/rule/reader.js';
import type { ProjectRootLocator } from '@/core/sandbox/workspace/project-root-locator.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Collaborators shared by host-backed permission gate instances.
 */
export class Services {
  public readonly assertPermission: Ro<PermissionAssert>;

  public readonly projectRootLocator: ProjectRootLocator;

  public readonly rulesReader: Ro<PermissionRulesReader> | undefined;

  public readonly sandboxResource: (full: string) => string;

  /**
   * Creates the services instance.
   *
   * @param assertPermission The assert permission input.
   * @param projectRootLocator The project root locator input.
   * @param sandboxResource The sandbox resource input.
   * @param rulesReader The rules reader input.
   */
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
