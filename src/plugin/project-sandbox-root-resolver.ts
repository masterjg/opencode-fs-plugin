import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootContext } from '@/plugin/root-context.js';
import type { SandboxRootResolver } from '@/plugin/sandbox-root-resolver.js';

/**
 * Resolves the canonical project root, falling back to the location directory.
 */
export class ProjectSandboxRootResolver implements SandboxRootResolver {
  private readonly emptyPathLength: number = CollectionSizes.empty;

  /**
   * Resolves the configured value.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  public resolve(context: Ro<RootContext>): string {
    let raw: string = context.location.project.canonical;
    if (raw.length === this.emptyPathLength) {
      raw = context.location.directory;
    }
    if (raw.length === this.emptyPathLength) {
      throw new FsError('opencode-fs-plugin: could not determine a sandbox root.', 'empty');
    }
    return raw;
  }
}
