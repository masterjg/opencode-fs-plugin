import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const EARLY_NON_PRINTING_END = 8;

const NON_PRINTING_LAST = 31;

const DELETE_CODEPOINT = 127;

const VERTICAL_TAB = 11;

const NON_PRINTING: RegExp = new RegExp(
  `[${String.fromCharCode(SequenceIndexes.first)}-${String.fromCharCode(EARLY_NON_PRINTING_END)}`
  + `${String.fromCharCode(VERTICAL_TAB)}-${String.fromCharCode(NON_PRINTING_LAST)}`
  + `${String.fromCharCode(DELETE_CODEPOINT)}]`,
  'gu',
);

const NON_DICTIONARY: RegExp = /[^A-Za-z0-9\s]/gu;

type FilterFlag = 'dictionary' | 'ignoreCase' | 'ignoreNonPrinting';

interface SortFilter {
  readonly flag: FilterFlag;
  readonly modifier: string;
  readonly pattern?: RegExp;
}

const CASE_FOLD_FILTER: SortFilter = { flag: 'ignoreCase', modifier: 'f' };

const DICTIONARY_FILTER: SortFilter = {
  flag: 'dictionary',
  modifier: 'd',
  pattern: NON_DICTIONARY,
};

const NON_PRINTING_FILTER: SortFilter = {
  flag: 'ignoreNonPrinting',
  modifier: 'i',
  pattern: NON_PRINTING,
};

/**
 * Applies sort value normalization filters before text comparison.
 */
export class SortValueNormalizer {
  private readonly empty: string = String();

  /**
   * Normalizes a sort value with the active filters.
   *
   * @param value The value input.
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  public normalize(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
  ): string {
    const withoutNonPrinting: string = this.applyFilter(
      value,
      input,
      spec,
      NON_PRINTING_FILTER,
    );
    const withoutSymbols: string = this.applyFilter(
      withoutNonPrinting,
      input,
      spec,
      DICTIONARY_FILTER,
    );
    return this.applyFilter(
      withoutSymbols,
      input,
      spec,
      CASE_FOLD_FILTER,
    );
  }

  /**
   * Applies the filter.
   *
   * @param value The value input.
   * @param input The input argument.
   * @param spec The spec input.
   * @param filter The filter input.
   * @returns The resulting value.
   */
  private applyFilter(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
    filter: Ro<SortFilter>,
  ): string {
    const enabled: boolean = (spec?.modifiers.has(filter.modifier) ?? false)
      || (input[filter.flag] ?? false);
    if (!enabled) {
      return value;
    }
    return typeof filter.pattern === 'undefined'
      ? value.toLowerCase()
      : value.replaceAll(filter.pattern, this.empty);
  }
}
