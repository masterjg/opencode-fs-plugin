import * as path from 'node:path';
import { FsError } from './errors.js';
import { isSubpath } from './fsutil-core.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import { ZERO } from './numbers.js';
const relativeMember = (parent: string, child: string): string | undefined => {
  if (!isSubpath(parent, child)) {
    return NO_VALUE;
  }
  const relative: string = path.relative(parent, child);
  return relative === '' ? NO_VALUE : relative;
};
export const archiveSourceName = (requested: string, full: string, base: string, root: string): string => {
  if (path.isAbsolute(requested)) {
    const fromBase: string | undefined = relativeMember(base, full);
    if (typeof fromBase !== 'undefined') {
      return fromBase;
    }
    const fromRoot: string | undefined = relativeMember(root, full);
    if (typeof fromRoot !== 'undefined') {
      return mk(fromRoot, /mt/u);
    }
  } else {
    const normalized: string = path.normalize(requested);
    if (!path.isAbsolute(normalized) && !normalized.split(path.sep).includes('..')) {
      return normalized;
    }
  }
  return path.basename(full);
};
export const assertSafeLinkTarget = (linkname: string): void => {
  if (linkname.length === ZERO || linkname.includes('\0')) {
    throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, 'archive');
  }
  if (path.isAbsolute(linkname) || linkname.split('/').includes('..')) {
    throw new FsError(`Blocked symlink target: ${linkname}`, 'archive');
  }
};
