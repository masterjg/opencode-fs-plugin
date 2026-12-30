import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

/**
 * Same-device and inode pair used by `-samefile`.
 */
interface SameFile {
  readonly dev: number;
  readonly ino: number;
}

/**
 * Evaluates owner, same-file, and empty-entry find expressions.
 */
export class EvalFindExpression {
  private readonly emptyLength: number = CollectionSizes.empty;

  private readonly equalValueDifference: number = CollectionSizes.empty;

  /**
   * Reports whether a directory has no entries or a file has zero bytes.
   *
   * @param sandbox The sandbox input.
   * @param full The full input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public async isEmpty(
    sandbox: Ro<Sandbox>,
    full: string,
    stats: Ro<Stats>,
  ): Promise<boolean> {
    if (stats.isDirectory()) {
      const entries = await sandbox.readdir(full);
      return entries.length === this.emptyLength;
    }
    return stats.size === this.emptyLength;
  }

  /**
   * Matches same-file, uid, and gid predicates.
   *
   * @param stats The stats input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  public ownerMatches(stats: Ro<Stats>, patterns: Ro<FindPatterns>): boolean {
    return this.samefileMatches(stats, patterns.samefile)
      && this.idMatches(patterns.uid, stats.uid)
      && this.idMatches(patterns.gid, stats.gid);
  }

  /**
   * Matches one numeric owner or group id expression.
   *
   * @param expected The expected input.
   * @param actual The actual input.
   * @returns The resulting value.
   */
  private idMatches(expected: number | null | undefined, actual: number): boolean {
    if (typeof expected === 'undefined') {
      return true;
    }
    if (expected === null) {
      return false;
    }
    return actual - expected === this.equalValueDifference;
  }

  /**
   * Matches optional same device and inode predicates.
   *
   * @param stats The stats input.
   * @param samefile The samefile input.
   * @returns The resulting value.
   */
  private samefileMatches(stats: Ro<Stats>, samefile: SameFile | undefined): boolean {
    if (typeof samefile === 'undefined') {
      return true;
    }
    return stats.dev - samefile.dev === this.equalValueDifference
      && stats.ino - samefile.ino === this.equalValueDifference;
  }
}
