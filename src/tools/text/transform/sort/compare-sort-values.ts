import { ByteUnits } from '@/core/byte-units.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const EARLIER_VERSION_ORDER = -1;
const EARLY_NON_PRINTING_END = 8;
const EQUAL_COMPARISON = 0;
const FIRST_SUFFIX_EXPONENT = 1;
const LATER_VERSION_ORDER = 1;
const NO_SUFFIX_EXPONENT = 0;
const NON_PRINTING_LAST = 31;
const DELETE_CODEPOINT = 127;
const ZERO_NUMERIC_VALUE = 0;
const VERTICAL_TAB = 11;
const NUMERIC_PATTERN: RegExp = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u;
const HUMAN_PATTERN: RegExp = /^(?<number>[+-]?(?:\d+\.?\d*|\.\d+))\s*(?<suffix>[KMGTPEZY]?)/iu;
const VERSION_PART_PATTERN: RegExp = /\d+|\D+/gu;
const DIGITS_PATTERN: RegExp = /^\d+$/u;
const NON_PRINTING: RegExp = new RegExp(
  `[${String.fromCharCode(SequenceIndexes.first)}-${String.fromCharCode(EARLY_NON_PRINTING_END)}`
  + `${String.fromCharCode(VERTICAL_TAB)}-${String.fromCharCode(NON_PRINTING_LAST)}`
  + `${String.fromCharCode(DELETE_CODEPOINT)}]`,
  'gu',
);
const NON_DICTIONARY: RegExp = /[^A-Za-z0-9\s]/gu;
const HUMAN_SUFFIXES = 'KMGTPEZY';

interface SortFilter {
  readonly flag: SortValueFlag;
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

type SortValueFlag = 'dictionary' | 'generalNumeric' | 'humanNumeric'
  | 'ignoreCase' | 'ignoreNonPrinting' | 'numeric' | 'version';

/** Compares sort values using text, numeric, human, and version modes. */
export class CompareSortValues {
  private readonly empty: string = String();

  private readonly equalComparison: number = EQUAL_COMPARISON;

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  private static flag(input: Ro<SortInput>, key: SortValueFlag): boolean {
    return input[key] ?? false;
  }

  private static generalEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('g') ?? false) || CompareSortValues.flag(input, 'generalNumeric');
  }

  private static humanEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('h') ?? false) || CompareSortValues.flag(input, 'humanNumeric');
  }

  private static numeric(value: string): number {
    const match: RegExpExecArray | null = NUMERIC_PATTERN.exec(value);
    return match === null ? ZERO_NUMERIC_VALUE : Number(match[SequenceIndexes.first]);
  }

  private static numericEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('n') ?? false) || CompareSortValues.flag(input, 'numeric');
  }

  private static versionEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('V') ?? false) || CompareSortValues.flag(input, 'version');
  }

  private static versionPart(left: string | undefined, right: string | undefined): number {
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

  /** Compares two values under the first active sort value mode. */
  public compare(
    left: string,
    right: string,
    input: Ro<SortInput>,
    spec?: Ro<SortKeySpec>,
  ): number {
    if (CompareSortValues.versionEnabled(input, spec)) {
      return this.versionCompare(left, right);
    }
    if (CompareSortValues.generalEnabled(input, spec)) {
      return CompareSortValues.numeric(left) - CompareSortValues.numeric(right);
    }
    if (CompareSortValues.humanEnabled(input, spec)) {
      return this.humanNumeric(left) - this.humanNumeric(right);
    }
    if (CompareSortValues.numericEnabled(input, spec)) {
      return CompareSortValues.numeric(left) - CompareSortValues.numeric(right);
    }
    return this.normalize(
      left,
      input,
      spec,
    ).localeCompare(this.normalize(
      right,
      input,
      spec,
    ));
  }

  /** Compares two natural version strings. */
  public versionCompare(left: string, right: string): number {
    const leftParts: string[] = left.match(VERSION_PART_PATTERN) ?? [];
    const rightParts: string[] = right.match(VERSION_PART_PATTERN) ?? [];
    const length: number = Math.max(leftParts.length, rightParts.length);
    for (let index: number = SequenceIndexes.first; index < length; index += SequenceIndexes.next) {
      const result: number = CompareSortValues.versionPart(leftParts[index], rightParts[index]);
      if (result !== this.equalComparison) {
        return result;
      }
    }
    return this.equalComparison;
  }

  private applyFilter(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
    filter: Ro<SortFilter>,
  ): string {
    const enabled: boolean = (spec?.modifiers.has(filter.modifier) ?? false)
      || CompareSortValues.flag(input, filter.flag);
    if (!enabled) {
      return value;
    }
    return typeof filter.pattern === 'undefined'
      ? value.toLowerCase()
      : value.replaceAll(filter.pattern, this.empty);
  }

  private humanNumeric(value: string): number {
    const match: RegExpExecArray | null = HUMAN_PATTERN.exec(value);
    if (match === null) {
      return ZERO_NUMERIC_VALUE;
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    const suffix: string = this.regexGroups.text(
      groups,
      'suffix',
      '',
    ).toUpperCase();
    const exponent: number = suffix === ''
      ? NO_SUFFIX_EXPONENT
      : HUMAN_SUFFIXES.indexOf(suffix) + FIRST_SUFFIX_EXPONENT;
    const factor: number = ByteUnits.bytesPerKibibyte ** exponent;
    return Number(groups.number) * factor;
  }

  private normalize(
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
}
