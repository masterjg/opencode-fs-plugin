import * as path from 'node:path';
import type { ArchiveSourceNaming } from './archive-source-naming.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/lexical-subpath-checker.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SubpathChecker } from '@/core/fs/paths/subpath-checker.js';

const PARENT_SEGMENT = '..';
const EMPTY = '';

/** Resolves stable archive names for requested source paths. */
export class RelativeArchiveSourceNamer implements ArchiveSourceNaming {
  private readonly parentSegment: string = PARENT_SEGMENT;

  private readonly paths: Ro<SubpathChecker> = new LexicalSubpathChecker();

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

  private relativeMember(parent: string, child: string): string | undefined {
    if (!this.paths.contains(parent, child)) {
      return NO_VALUE;
    }
    const relative: string = path.relative(parent, child);
    return relative === EMPTY ? NO_VALUE : relative;
  }
}
