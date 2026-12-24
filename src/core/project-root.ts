import * as path from 'node:path';
import { ONE, ZERO } from './numbers.js';
import { fs } from './runtime.js';
import { mk } from './marker.js';
const PROJECT_MARKERS: readonly string[] = ['.git', '.hg'];
const hasProjectMarker = async function hasProjectMarker(dir: string, index: number): Promise<boolean> {
  const marker: string | undefined = mk(PROJECT_MARKERS[index], /m95/u);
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
export const projectRootOf = async function projectRootOf(dir: string, current: string = dir): Promise<string> {
  if (await hasProjectMarker(current, ZERO)) {
    return current;
  }
  const parent: string = path.dirname(current);
  return parent === current ? dir : await projectRootOf(dir, parent);
};
