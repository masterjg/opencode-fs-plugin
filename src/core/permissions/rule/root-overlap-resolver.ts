import { CollectionSizes } from '@/core/collection-sizes.js';
import type {
  RootPatternExtractor as WildcardRootPatternExtractor,
} from '@/core/permissions/wildcard/root-pattern-extractor.js';

const ROOT_PATH = '/';

const GLOB_SUFFIX: RegExp = /[?*][\s\S]*$/u;

/**
 * Resolves overlapping roots and resource patterns for rule invalidation.
 */
export class RootOverlapResolver {
  private readonly extractor: WildcardRootPatternExtractor;

  /**
   * Creates the root overlap resolver instance.
   *
   * @param extractor The extractor input.
   */
  public constructor(extractor: WildcardRootPatternExtractor) {
    this.extractor = extractor;
  }

  /**
   * Handles the literal prefix operation.
   *
   * @param resource The resource input.
   * @returns The resulting value.
   */
  private static literalPrefix(resource: string): string {
    return resource.replace(GLOB_SUFFIX, '');
  }

  /**
   * Handles the path overlap operation.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  private static pathOverlap(left: string, right: string): boolean {
    return left === ROOT_PATH || right === ROOT_PATH
      || left === right
      || left.startsWith(`${right}${ROOT_PATH}`)
      || right.startsWith(`${left}${ROOT_PATH}`);
  }

  /**
   * Handles the prefix overlap operation.
   *
   * @param prefix The prefix input.
   * @param root The root input.
   * @returns The resulting value.
   */
  private static prefixOverlap(prefix: string, root: string): boolean {
    if (prefix.length === CollectionSizes.empty) {
      return true;
    }
    const rooted: string = root === ROOT_PATH ? ROOT_PATH : `${root}${ROOT_PATH}`;
    return rooted.startsWith(prefix) || prefix.startsWith(rooted);
  }

  /**
   * Handles the glob overlaps operation.
   *
   * @param pattern The pattern input.
   * @param resource The resource input.
   * @returns The resulting value.
   */
  public globOverlaps(pattern: string, resource: string): boolean {
    const extracted: string | undefined = this.extractor.extract(resource);
    const compared: string = typeof extracted === 'undefined' ? resource : extracted;
    return RootOverlapResolver.prefixOverlap(
      RootOverlapResolver.literalPrefix(pattern),
      RootOverlapResolver.literalPrefix(compared),
    );
  }

  /**
   * Handles the overlaps operation.
   *
   * @param root The root input.
   * @param resource The resource input.
   * @returns The resulting value.
   */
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
