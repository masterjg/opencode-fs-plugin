import * as path from 'node:path';

const PARENT_SEGMENT = '..';

/**
 * Lexical parent-child containment checker.
 */
export class LexicalSubpathChecker {
  private readonly parentSegment: string = PARENT_SEGMENT;

  /**
   * Handles the contains operation.
   *
   * @param parent The parent input.
   * @param child The child input.
   * @returns The resulting value.
   */
  public contains(parent: string, child: string): boolean {
    const relative: string = path.relative(parent, child);
    if (relative === '') {
      return true;
    }
    if (relative.startsWith(this.parentSegment)) {
      return false;
    }
    return !path.isAbsolute(relative);
  }
}
