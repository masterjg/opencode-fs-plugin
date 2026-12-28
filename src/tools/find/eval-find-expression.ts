import type { FindExpressionEvaluating } from './find-expression-evaluating.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { Stats } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Same-device and inode pair used by `-samefile`. */
interface SameFile {
  readonly dev: number;
  readonly ino: number;
}

/** Evaluates owner, same-file, and empty-entry find expressions. */
export class EvalFindExpression implements FindExpressionEvaluating {
  private readonly zero: number = ZERO;

  /** Reports whether a directory has no entries or a file has zero bytes. */
  public async isEmpty(
    sandbox: Ro<Sandbox>,
    full: string,
    stats: Ro<Stats>,
  ): Promise<boolean> {
    if (stats.isDirectory()) {
      const entries = await sandbox.readdir(full);
      return entries.length === this.zero;
    }
    return stats.size === this.zero;
  }

  /** Matches same-file, uid, and gid predicates. */
  public ownerMatches(stats: Ro<Stats>, patterns: Ro<FindPatterns>): boolean {
    return this.samefileMatches(stats, patterns.samefile)
      && this.idMatches(patterns.uid, stats.uid)
      && this.idMatches(patterns.gid, stats.gid);
  }

  /** Matches one numeric owner or group id expression. */
  private idMatches(expected: number | null | undefined, actual: number): boolean {
    if (typeof expected === 'undefined') {
      return true;
    }
    if (expected === null) {
      return false;
    }
    return actual - expected === this.zero;
  }

  /** Matches optional same device and inode predicates. */
  private samefileMatches(stats: Ro<Stats>, samefile: SameFile | undefined): boolean {
    if (typeof samefile === 'undefined') {
      return true;
    }
    return stats.dev - samefile.dev === this.zero && stats.ino - samefile.ino === this.zero;
  }
}
