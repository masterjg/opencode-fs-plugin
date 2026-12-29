import * as path from 'node:path';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';

const NULL_BYTE = '\0';
const SLASH = '/';
const PARENT_SEGMENT = '..';

/** Resolves archive member names to safe relative paths with optional stripping. */
export class ArchiveMemberPathResolver {
  private readonly parentSegment: string = PARENT_SEGMENT;

  private readonly zero: number = Digits.zero;

  public resolve(name: string, strip: number = this.zero): string | undefined {
    if (name.includes(NULL_BYTE) || path.isAbsolute(name)) {
      throw new FsError(`Blocked archive path: ${name}`, 'archive');
    }
    const parts: string[] = name
      .split(SLASH)
      .filter((part: string): boolean => part.length > this.zero);
    if (parts.includes(this.parentSegment)) {
      throw new FsError(`Blocked archive path: ${name}`, 'archive');
    }
    const stripped: string[] = parts.slice(strip);
    return stripped.length === this.zero ? NO_VALUE : stripped.join(path.sep);
  }
}
