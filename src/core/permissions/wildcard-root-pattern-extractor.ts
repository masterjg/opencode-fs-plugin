import * as path from 'node:path';
import { NO_VALUE } from '../support/absent/no-value.js';
import type { RootPatternExtractor } from './root-pattern-extractor.js';
import { THREE } from '../support/numbers/three.js';
import { TWO } from '../support/numbers/two.js';
import { ZERO } from '../support/numbers/zero.js';

const ROOT = '/';
const STAR = '*';
const STAR_STAR_SUFFIX = '/**';
const STAR_SUFFIX = '/*';

/** Extracts rooted subtree directories from trailing-wildcard resources. */
export class WildcardRootPatternExtractor implements RootPatternExtractor {
  private readonly rootPath: string = ROOT;

  private static suffixRoot(resource: string): string | undefined {
    if (resource === STAR) {
      return '';
    }
    if (!resource.startsWith(ROOT)) {
      return NO_VALUE;
    }
    if (resource.endsWith(STAR_STAR_SUFFIX)) {
      return resource.slice(ZERO, resource.length - THREE);
    }
    if (resource.endsWith(STAR_SUFFIX)) {
      return resource.slice(ZERO, resource.length - TWO);
    }
    return NO_VALUE;
  }

  public extract(resource: string): string | undefined {
    const prefix: string | undefined = WildcardRootPatternExtractor.suffixRoot(resource);
    if (typeof prefix === 'undefined' || prefix.includes(STAR) || prefix.includes('?')) {
      return NO_VALUE;
    }
    if (prefix.length === ZERO) {
      return this.rootPath;
    }
    const root: string = path.resolve(prefix);
    return root === prefix && root !== this.rootPath ? prefix : NO_VALUE;
  }
}
