import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';

const NULL_BYTE = '\0';

const PARENT_SEGMENT = '..';

/**
 * Rejects empty, absolute, NUL-containing, or traversing symlink targets.
 */
export class RelativeLinkTargetChecker {
  private readonly parentSegment: string = PARENT_SEGMENT;

  /**
   * Checks the configured value.
   *
   * @param linkname The linkname input.
   */
  public check(linkname: string): void {
    if (linkname.length === CollectionSizes.empty || linkname.includes(NULL_BYTE)) {
      throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, 'archive');
    }
    if (path.isAbsolute(linkname) || linkname.split('/').includes(this.parentSegment)) {
      throw new FsError(`Blocked symlink target: ${linkname}`, 'archive');
    }
  }
}
