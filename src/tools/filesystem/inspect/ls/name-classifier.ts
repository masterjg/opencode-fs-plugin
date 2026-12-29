import { Digits } from '@/core/support/numbers/digits.js';
import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const OCTAL_111 = 0o111;

/** Stat predicates and mode bits needed for ls classify indicators. */
interface ClassificationStats extends FileTypeStats {
  readonly mode: number | bigint;
}

/** Appends ls classify indicators to entry names using stat predicates and mode bits. */
export class NameClassifier {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  /** Appends the entry type indicator when classification is enabled. */
  public classify(name: string, stats: Ro<ClassificationStats>, enabled: boolean): string {
    if (!enabled) {
      return name;
    }
    if (stats.isDirectory()) {
      return `${name}/`;
    }
    if (stats.isSymbolicLink()) {
      return `${name}@`;
    }
    if (stats.isFIFO()) {
      return `${name}|`;
    }
    if (stats.isSocket()) {
      return `${name}=`;
    }
    if (this.bitwise.and(this.numbers.toNumber(stats.mode), OCTAL_111) !== Digits.zero) {
      return `${name}*`;
    }
    return name;
  }
}
