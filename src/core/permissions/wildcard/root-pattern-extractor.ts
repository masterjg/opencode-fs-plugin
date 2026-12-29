import * as path from 'node:path';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '../../support/no-value.js';

const ROOT = '/';
const STAR = '*';
const STAR_STAR_SUFFIX = '/**';
const STAR_SUFFIX = '/*';

/** Extracts rooted subtree directories from trailing-wildcard resources. */
export class RootPatternExtractor {
  private readonly rootPath: string = ROOT;

  private static suffixRoot(resource: string): string | undefined {
    if (resource === STAR) {
      return '';
    }
    if (!resource.startsWith(ROOT)) {
      return NO_VALUE;
    }
    if (resource.endsWith(STAR_STAR_SUFFIX)) {
      return resource.slice(Digits.zero, resource.length - Digits.three);
    }
    if (resource.endsWith(STAR_SUFFIX)) {
      return resource.slice(Digits.zero, resource.length - Digits.two);
    }
    return NO_VALUE;
  }

  public extract(resource: string): string | undefined {
    const prefix: string | undefined = RootPatternExtractor.suffixRoot(resource);
    if (typeof prefix === 'undefined' || prefix.includes(STAR) || prefix.includes('?')) {
      return NO_VALUE;
    }
    if (prefix.length === Digits.zero) {
      return this.rootPath;
    }
    const root: string = path.resolve(prefix);
    return root === prefix && root !== this.rootPath ? prefix : NO_VALUE;
  }
}
