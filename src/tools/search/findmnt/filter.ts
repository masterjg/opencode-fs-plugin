import { Digits } from '@/core/support/numbers/digits.js';
import type { Input as FindmntInput } from '@/tools/search/findmnt/input.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const ROOT = '/';
const SLASH = '/';
const TRAILING_SLASHES: RegExp = /\/+$/u;

/** Applies filesystem type and path filters to parsed mount rows. */
export class Filter {
  private readonly root: string = ROOT;

  private readonly slash: string = SLASH;

  private readonly trailingSlashes: RegExp = TRAILING_SLASHES;

  private readonly zero: number = Digits.zero;

  /** Filters rows by filesystem type and normalized path filters. */
  public filter(rows: readonly Ro<MountInfo>[], input: Ro<FindmntInput>): MountInfo[] {
    const filters: string[] = this.normalize(input.paths ?? []);
    return rows
      .filter((row: Ro<MountInfo>): boolean => typeof input.fsType === 'undefined' || row.fsType === input.fsType)
      .filter((row: Ro<MountInfo>): boolean => this.matchesPath(row, filters));
  }

  /** Checks whether a row matches any normalized path filter. */
  private matchesPath(row: Ro<MountInfo>, filters: readonly string[]): boolean {
    if (filters.length === this.zero) {
      return true;
    }
    return filters.some((path: string): boolean => this.matchesPrefix(row.target, path));
  }

  /** Checks whether a mount target and filter path overlap as prefixes. */
  private matchesPrefix(target: string, path: string): boolean {
    return target === path
      || target === this.root
      || path.startsWith(`${target}${this.slash}`)
      || target.startsWith(`${path}${this.slash}`);
  }

  /** Trims trailing slashes, mapping empty results to root. */
  private normalize(paths: readonly string[]): string[] {
    return paths.map((value: string): string => {
      const trimmed: string = value.replace(this.trailingSlashes, '');
      return trimmed.length > this.zero ? trimmed : this.root;
    });
  }
}
