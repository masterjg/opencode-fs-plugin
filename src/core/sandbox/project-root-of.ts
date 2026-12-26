import * as path from 'node:path';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

const PROJECT_MARKERS: readonly string[] = ['.git', '.hg'];

const hasProjectMarker = async function hasProjectMarker(
  runtime: Ro<Runtime>,
  dir: string,
): Promise<boolean> {
  const found: readonly boolean[] = await Promise.all(PROJECT_MARKERS.map(
    async (marker: string): Promise<boolean> => {
      try {
        await runtime.fs.lstat(path.join(dir, marker));
        return true;
      } catch {
        return false;
      }
    },
  ));
  return found.some((present: boolean): boolean => present);
};

/** Walks upward looking for a git or mercurial project marker. */
export const projectRootOf = async function projectRootOf(
  runtime: Ro<Runtime>,
  directory: string,
  current: string = directory,
): Promise<string> {
  if (await hasProjectMarker(runtime, current)) {
    return current;
  }
  const parent: string = path.dirname(current);
  return parent === current
    ? directory
    : await projectRootOf(
      runtime,
      directory,
      parent,
    );
};
