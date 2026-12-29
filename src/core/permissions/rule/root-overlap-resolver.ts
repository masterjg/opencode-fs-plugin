
import type { WildcardRootPatternExtractor } from '../wildcard/root-pattern-extractor.js';
import { ZERO } from '../../support/numbers/digits/zero.js';

const ROOT_PATH = '/';
const GLOB_SUFFIX: RegExp = /[?*][\s\S]*$/u;

/** Resolves overlapping roots and resource patterns for rule invalidation. */
export class RuleRootOverlapResolver {
  private readonly extractor: WildcardRootPatternExtractor;

  public constructor(extractor: WildcardRootPatternExtractor) {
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

  public globOverlaps(pattern: string, resource: string): boolean {
    const extracted: string | undefined = this.extractor.extract(resource);
    const compared: string = typeof extracted === 'undefined' ? resource : extracted;
    return RuleRootOverlapResolver.prefixOverlap(
      RuleRootOverlapResolver.literalPrefix(pattern),
      RuleRootOverlapResolver.literalPrefix(compared),
    );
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
