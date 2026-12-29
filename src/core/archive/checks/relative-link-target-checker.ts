import * as path from 'node:path';
import { FsError } from '@/core/support/errors/fs-error.js';

import { ZERO } from '@/core/support/numbers/digits/zero.js';

const NULL_BYTE = '\0';
const PARENT_SEGMENT = '..';

/** Rejects empty, absolute, NUL-containing, or traversing symlink targets. */
export class RelativeLinkTargetChecker {
  private readonly parentSegment: string = PARENT_SEGMENT;

  private readonly zero: number = ZERO;

  public check(linkname: string): void {
    if (linkname.length === this.zero || linkname.includes(NULL_BYTE)) {
      throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, 'archive');
    }
    if (path.isAbsolute(linkname) || linkname.split('/').includes(this.parentSegment)) {
      throw new FsError(`Blocked symlink target: ${linkname}`, 'archive');
    }
  }
}
