import * as path from 'node:path';
import type { SubpathChecker } from './subpath-checker.js';

const PARENT_SEGMENT = '..';

/** Lexical parent-child containment checker. */
export class LexicalSubpathChecker implements SubpathChecker {
  private readonly parentSegment: string = PARENT_SEGMENT;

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
