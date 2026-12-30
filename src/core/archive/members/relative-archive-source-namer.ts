import * as path from 'node:path';
import { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import { NO_VALUE } from '@/core/no-value.js';

const PARENT_SEGMENT = '..';

const EMPTY = '';

/**
 * Resolves stable archive names for requested source paths.
 */
export class RelativeArchiveSourceNamer {
  private readonly parentSegment: string = PARENT_SEGMENT;

  private readonly paths: LexicalSubpathChecker = new LexicalSubpathChecker();

  /**
   * Handles the name operation.
   *
   * @param requested The requested input.
   * @param full The full input.
   * @param base The base input.
   * @param root The root input.
   * @returns The resulting value.
   */
  public name(
    requested: string,
    full: string,
    base: string,
    root: string,
  ): string {
    if (path.isAbsolute(requested)) {
      const fromBase: string | undefined = this.relativeMember(base, full);
      if (typeof fromBase !== 'undefined') {
        return fromBase;
      }
      const fromRoot: string | undefined = this.relativeMember(root, full);
      if (typeof fromRoot !== 'undefined') {
        return fromRoot;
      }
    } else {
      const normalized: string = path.normalize(requested);
      const parts: readonly string[] = normalized.split(path.sep);
      if (!path.isAbsolute(normalized) && !parts.includes(this.parentSegment)) {
        return normalized;
      }
    }
    return path.basename(full);
  }

  /**
   * Handles the relative member operation.
   *
   * @param parent The parent input.
   * @param child The child input.
   * @returns The resulting value.
   */
  private relativeMember(parent: string, child: string): string | undefined {
    if (!this.paths.contains(parent, child)) {
      return NO_VALUE;
    }
    const relative: string = path.relative(parent, child);
    return relative === EMPTY ? NO_VALUE : relative;
  }
}
