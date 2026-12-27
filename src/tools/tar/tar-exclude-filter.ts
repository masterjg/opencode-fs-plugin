import * as path from 'node:path';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TarExcludeFiltering } from './tar-exclude-filtering.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Exclude-glob filter that prunes excluded directory subtrees. */
export class TarExcludeFilter implements TarExcludeFiltering {
  private readonly excludedDirs: string[] = [];

  private readonly excludes: ((input: string) => boolean) | undefined;

  private readonly nodePath: typeof path = path;

  public constructor(excludes: ((input: string) => boolean) | undefined) {
    this.excludes = excludes;
  }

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
