import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';

const EXECUTABLE_PERMISSION_MASK = 0o111;

const NO_MODE_BITS = 0;

/**
 * Stat predicates and mode bits needed for ls classify indicators.
 */
interface ClassificationStats extends FileTypeStats {
  readonly mode: number | bigint;
}

/**
 * Appends ls classify indicators to entry names using stat predicates and mode bits.
 */
export class NameClassifier {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  /**
   * Appends the entry type indicator when classification is enabled.
   *
   * @param name The name input.
   * @param stats The stats input.
   * @param enabled The enabled input.
   * @returns The resulting value.
   */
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
    if (this.bitwise.and(this.numbers.toNumber(stats.mode), EXECUTABLE_PERMISSION_MASK) !== NO_MODE_BITS) {
      return `${name}*`;
    }
    return name;
  }
}
