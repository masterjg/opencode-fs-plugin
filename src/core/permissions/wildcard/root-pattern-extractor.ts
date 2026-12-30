import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const ROOT = '/';

const STAR = '*';

const STAR_STAR_SUFFIX = '/**';

const STAR_SUFFIX = '/*';

/**
 * Extracts rooted subtree directories from trailing-wildcard resources.
 */
export class RootPatternExtractor {
  private readonly rootPath: string = ROOT;

  /**
   * Handles the suffix root operation.
   *
   * @param resource The resource input.
   * @returns The resulting value.
   */
  private static suffixRoot(resource: string): string | undefined {
    if (resource === STAR) {
      return '';
    }
    if (!resource.startsWith(ROOT)) {
      return NO_VALUE;
    }
    if (resource.endsWith(STAR_STAR_SUFFIX)) {
      return resource.slice(SequenceIndexes.first, resource.length - STAR_STAR_SUFFIX.length);
    }
    if (resource.endsWith(STAR_SUFFIX)) {
      return resource.slice(SequenceIndexes.first, resource.length - STAR_SUFFIX.length);
    }
    return NO_VALUE;
  }

  /**
   * Handles the extract operation.
   *
   * @param resource The resource input.
   * @returns The resulting value.
   */
  public extract(resource: string): string | undefined {
    const prefix: string | undefined = RootPatternExtractor.suffixRoot(resource);
    if (typeof prefix === 'undefined' || prefix.includes(STAR) || prefix.includes('?')) {
      return NO_VALUE;
    }
    if (prefix.length === CollectionSizes.empty) {
      return this.rootPath;
    }
    const root: string = path.resolve(prefix);
    return root === prefix && root !== this.rootPath ? prefix : NO_VALUE;
  }
}
