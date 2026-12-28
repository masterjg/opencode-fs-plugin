import type { ArchiveMemberNameNormalizing } from './archive-member-name-normalizing.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';

const BACKSLASH = '\\';
const SLASH = '/';
const CURRENT_SEGMENT = '.';
const PARENT_SEGMENT = '..';
const LEADING_SLASHES: RegExp = /^\/+/u;
const EMPTY = '';

/** Normalizes archive member names and rejects unsafe paths. */
export class SafeArchiveMemberNameNormalizer implements ArchiveMemberNameNormalizing {
  private readonly one: number = ONE;

  private readonly parentSegment: string = PARENT_SEGMENT;

  public normalize(name: string): string {
    const normalized: string = name
      .replaceAll(BACKSLASH, SLASH)
      .replace(LEADING_SLASHES, EMPTY);
    const parts: string[] = normalized
      .split(SLASH)
      .filter((part: string): boolean => part !== EMPTY && part !== CURRENT_SEGMENT);
    if (parts.length < this.one || parts.includes(this.parentSegment)) {
      throw new FsError(`Unsafe archive member: "${name}".`, 'archive');
    }
    return parts.join(SLASH);
  }
}
