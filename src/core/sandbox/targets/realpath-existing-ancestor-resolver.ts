import * as path from 'node:path';
import type { ExistingAncestor } from '@/core/sandbox/targets/existing-ancestor.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';

/**
 * Existing-ancestor resolver using realpath over the injected sandbox runtime.
 */
export class RealpathExistingAncestorResolver {
  /**
   * Resolves the configured value.
   *
   * @param context The context input.
   * @param absolutePath The absolute path input.
   * @returns The resulting value.
   */
  public async resolve(
    context: Ro<SandboxContext>,
    absolutePath: string,
  ): Promise<ExistingAncestor> {
    return await this.descend(
      context,
      absolutePath,
      [],
    );
  }

  /**
   * Handles the descend operation.
   *
   * @param context The context input.
   * @param node The node input.
   * @param tail The tail input.
   * @returns The resulting value.
   */
  private async descend(
    context: Ro<SandboxContext>,
    node: string,
    tail: readonly string[],
  ): Promise<ExistingAncestor> {
    const root: string = path.parse(node).root;
    if (node !== root) {
      try {
        await context.runtime.fs.lstat(node);
      } catch (error: unknown) {
        if (!context.errors.isMissing(error)) {
          throw context.errors.from(error, 'access');
        }
        return await this.descend(
          context,
          path.dirname(node),
          [path.basename(node), ...tail],
        );
      }
    }
    try {
      const real: string = await context.runtime.fs.realpath(node);
      return { real, tail: [...tail] };
    } catch (error: unknown) {
      throw context.errors.from(error, 'access');
    }
  }
}
