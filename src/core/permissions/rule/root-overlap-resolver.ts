import { CollectionSizes } from '@/core/collection-sizes.js';
import type {
  RootPatternExtractor as WildcardRootPatternExtractor,
} from '@/core/permissions/wildcard/root-pattern-extractor.js';

const ROOT_PATH = '/';

const GLOB_SUFFIX: RegExp = /[?*][\s\S]*$/u;

/** Resolves overlapping roots and resource patterns for rule invalidation. */
export class RootOverlapResolver {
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
    if (prefix.length === CollectionSizes.empty) {
      return true;
    }
    const rooted: string = root === ROOT_PATH ? ROOT_PATH : `${root}${ROOT_PATH}`;
    return rooted.startsWith(prefix) || prefix.startsWith(rooted);
  }

  public globOverlaps(pattern: string, resource: string): boolean {
    const extracted: string | undefined = this.extractor.extract(resource);

    const compared: string = typeof extracted === 'undefined' ? resource : extracted;
    return RootOverlapResolver.prefixOverlap(
      RootOverlapResolver.literalPrefix(pattern),
      RootOverlapResolver.literalPrefix(compared),
    );
  }

  public overlaps(root: string, resource: string): boolean {
    const other: string | undefined = this.extractor.extract(resource);
    if (typeof other === 'undefined') {
      return RootOverlapResolver.prefixOverlap(
        RootOverlapResolver.literalPrefix(resource),
        root,
      );
    }
    return RootOverlapResolver.pathOverlap(root, other);
  }
}
