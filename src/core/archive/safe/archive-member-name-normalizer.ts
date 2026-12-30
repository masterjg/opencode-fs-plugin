import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';

const BACKSLASH = '\\';

const SLASH = '/';

const CURRENT_SEGMENT = '.';

const PARENT_SEGMENT = '..';

const LEADING_SLASHES: RegExp = /^\/+/u;

const EMPTY = '';

/**
 * Normalizes archive member names and rejects unsafe paths.
 */
export class ArchiveMemberNameNormalizer {
  private readonly parentSegment: string = PARENT_SEGMENT;

  /**
   * Normalizes the configured value.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public normalize(name: string): string {
    const normalized: string = name
      .replaceAll(BACKSLASH, SLASH)
      .replace(LEADING_SLASHES, EMPTY);
    const parts: string[] = normalized
      .split(SLASH)
      .filter((part: string): boolean => part !== EMPTY && part !== CURRENT_SEGMENT);
    if (parts.length < CollectionSizes.single || parts.includes(this.parentSegment)) {
      throw new FsError(`Unsafe archive member: "${name}".`, 'archive');
    }
    return parts.join(SLASH);
  }
}
