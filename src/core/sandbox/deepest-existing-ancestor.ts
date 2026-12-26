import * as path from 'node:path';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Finds the deepest existing ancestor and the missing path tail below it. */
export const deepestExistingAncestor = async (
  context: Ro<SandboxContext>,
  absolutePath: string,
): Promise<{ readonly real: string; readonly tail: string[] }> => {
  const root: string = path.parse(absolutePath).root;
  const descend = async (
    node: string,
    tail: readonly string[],
  ): Promise<{ readonly real: string; readonly tail: string[] }> => {
    if (node !== root) {
      try {
        await context.runtime.fs.lstat(node);
      } catch (error: unknown) {
        if (!context.errors.isMissing(error)) {
          throw context.errors.from(error, 'access');
        }
        return await descend(path.dirname(node), [path.basename(node), ...tail]);
      }
    }
    try {
      const real: string = await context.runtime.fs.realpath(node);
      return { real, tail: [...tail] };
    } catch (error: unknown) {
      throw context.errors.from(error, 'access');
    }
  };
  return await descend(absolutePath, []);
};
