import * as path from 'node:path';
import { ONE, ZERO } from './numbers.js';
import { fs } from './runtime.js';

const PROJECT_MARKERS: readonly string[] = ['.git', '.hg'];

/**
 * Reports whether one project marker exists under a directory.
 *
 * @param dir - Directory to inspect.
 * @param index - Marker index.
 * @returns True when the marker exists.
 */
const hasProjectMarker = async function hasProjectMarker(dir: string, index: number): Promise<boolean> {
  const marker: string | undefined = PROJECT_MARKERS[index];
  if (typeof marker === 'undefined') {
    return false;
  }
  try {
    await fs.lstat(path.join(dir, marker));
    return true;
  } catch {
    return await hasProjectMarker(dir, index + ONE);
  }
};

/**
 * Finds the nearest ancestor containing a project marker.
 *
 * @param dir - Starting directory.
 * @param current - Current ancestor in the walk.
 * @returns The project root or the starting directory.
 */
export const projectRootOf = async function projectRootOf(dir: string, current: string = dir): Promise<string> {
  if (await hasProjectMarker(current, ZERO)) {
    return current;
  }
  const parent: string = path.dirname(current);
  return parent === current ? dir : await projectRootOf(dir, parent);
};
