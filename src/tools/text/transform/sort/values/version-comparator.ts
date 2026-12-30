import { SequenceIndexes } from '@/core/sequence-indexes.js';

const EARLIER_VERSION_ORDER = -1;

const EQUAL_VERSION_ORDER = 0;

const LATER_VERSION_ORDER = 1;

const DIGITS_PATTERN: RegExp = /^\d+$/u;

const VERSION_PART_PATTERN: RegExp = /\d+|\D+/gu;

/**
 * Compares version strings by natural numeric and lexical chunks.
 */
export class VersionComparator {
  private readonly equalOrder: number = EQUAL_VERSION_ORDER;

  /**
   * Handles the part operation.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  private static part(left: string | undefined, right: string | undefined): number {
    if (typeof left === 'undefined') {
      return EARLIER_VERSION_ORDER;
    }
    if (typeof right === 'undefined') {
      return LATER_VERSION_ORDER;
    }
    if (DIGITS_PATTERN.test(left) && DIGITS_PATTERN.test(right)) {
      return Number(left) - Number(right);
    }
    return left.localeCompare(right);
  }

  /**
   * Compares two natural version strings.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  public compare(left: string, right: string): number {
    const leftParts: string[] = left.match(VERSION_PART_PATTERN) ?? [];
    const rightParts: string[] = right.match(VERSION_PART_PATTERN) ?? [];
    const length: number = Math.max(leftParts.length, rightParts.length);
    for (let index: number = SequenceIndexes.first; index < length; index += SequenceIndexes.next) {
      const result: number = VersionComparator.part(leftParts[index], rightParts[index]);
      if (result !== this.equalOrder) {
        return result;
      }
    }
    return this.equalOrder;
  }
}
