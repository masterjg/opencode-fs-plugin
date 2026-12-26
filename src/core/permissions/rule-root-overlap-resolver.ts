import type { RootOverlapResolver } from './root-overlap-resolver.js';
import type { RootPatternExtractor } from './root-pattern-extractor.js';
import { ZERO } from '../support/numbers/zero.js';

const ROOT_PATH = '/';
const GLOB_SUFFIX: RegExp = /[?*][\s\S]*$/u;

/** Resolves overlapping roots and resource patterns for rule invalidation. */
export class RuleRootOverlapResolver implements RootOverlapResolver {
  private readonly extractor: RootPatternExtractor;

  public constructor(extractor: RootPatternExtractor) {
    this.extractor = extractor;
  }

  private static literalPrefix(resource: string): string {
    return resource.replace(GLOB_SUFFIX, '');
  }

  private static pathOverlap(left: string, right: string): boolean {
    return left === ROOT_PATH || right === ROOT_PATH
      || left === right
      || left.startsWith(`${right}${ROOT_PATH}`)
      || right.startsWith(`${left}${ROOT_PATH}`);
  }

  private static prefixOverlap(prefix: string, root: string): boolean {
    if (prefix.length === ZERO) {
      return true;
    }
    const rooted: string = root === ROOT_PATH ? ROOT_PATH : `${root}${ROOT_PATH}`;
    return rooted.startsWith(prefix) || prefix.startsWith(rooted);
  }

  public overlaps(root: string, resource: string): boolean {
    const other: string | undefined = this.extractor.extract(resource);
    if (typeof other === 'undefined') {
      return RuleRootOverlapResolver.prefixOverlap(
        RuleRootOverlapResolver.literalPrefix(resource),
        root,
      );
    }
    return RuleRootOverlapResolver.pathOverlap(root, other);
  }
}
