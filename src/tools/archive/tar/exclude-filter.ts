import * as path from 'node:path';
import type { Ro } from '@/core/readonly/ro.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/**
 * Exclude-glob filter that prunes excluded directory subtrees.
 */
export class ExcludeFilter {
  private readonly excludedDirs: string[] = [];

  private readonly excludes: ((input: string) => boolean) | undefined;

  private readonly nodePath: typeof path = path;

  /**
   * Creates the exclude filter instance.
   *
   * @param excludes The excludes input.
   */
  public constructor(excludes: ((input: string) => boolean) | undefined) {
    this.excludes = excludes;
  }

  /**
   * Handles the include operation.
   *
   * @param entry The entry input.
   * @param member The member input.
   * @returns The resulting value.
   */
  public include(entry: Ro<WalkEntry>, member: string): boolean {
    if (this.excludedDirs.some(
      (dir: string): boolean => entry.path === dir
        || entry.path.startsWith(dir + this.nodePath.sep),
    )) {
      return false;
    }
    if (!(this.excludes?.(member) ?? false)) {
      return true;
    }
    if (entry.stats.isDirectory()) {
      this.excludedDirs.push(entry.path);
    }
    return false;
  }
}
