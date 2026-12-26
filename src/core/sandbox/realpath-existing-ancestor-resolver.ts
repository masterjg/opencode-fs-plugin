import * as path from 'node:path';
import type { ExistingAncestor } from './existing-ancestor.js';
import type { ExistingAncestorResolver } from './existing-ancestor-resolver.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Existing-ancestor resolver using realpath over the injected sandbox runtime. */
export class RealpathExistingAncestorResolver implements ExistingAncestorResolver {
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
