import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';

const NULL_BYTE = '\0';

const SLASH = '/';

const PARENT_SEGMENT = '..';

/**
 * Resolves archive member names to safe relative paths with optional stripping.
 */
export class ArchiveMemberPathResolver {
  private readonly parentSegment: string = PARENT_SEGMENT;

  /**
   * Resolves the configured value.
   *
   * @param name The name input.
   * @param strip The strip input.
   * @returns The resulting value.
   */
  public resolve(name: string, strip: number = CollectionSizes.empty): string | undefined {
    if (name.includes(NULL_BYTE) || path.isAbsolute(name)) {
      throw new FsError(`Blocked archive path: ${name}`, 'archive');
    }
    const parts: string[] = name
      .split(SLASH)
      .filter((part: string): boolean => part.length > CollectionSizes.empty);
    if (parts.includes(this.parentSegment)) {
      throw new FsError(`Blocked archive path: ${name}`, 'archive');
    }
    const stripped: string[] = parts.slice(strip);
    return stripped.length === CollectionSizes.empty ? NO_VALUE : stripped.join(path.sep);
  }
}
