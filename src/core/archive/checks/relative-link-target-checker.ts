import * as path from 'node:path';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';

const NULL_BYTE = '\0';
const PARENT_SEGMENT = '..';

/** Rejects empty, absolute, NUL-containing, or traversing symlink targets. */
export class RelativeLinkTargetChecker {
  private readonly parentSegment: string = PARENT_SEGMENT;

  private readonly zero: number = Digits.zero;

  public check(linkname: string): void {
    if (linkname.length === this.zero || linkname.includes(NULL_BYTE)) {
      throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, 'archive');
    }
    if (path.isAbsolute(linkname) || linkname.split('/').includes(this.parentSegment)) {
      throw new FsError(`Blocked symlink target: ${linkname}`, 'archive');
    }
  }
}
