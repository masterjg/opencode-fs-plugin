import { ByteUnits } from '@/core/byte-units.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';
import { SortValueNormalizer } from '@/tools/text/transform/sort/values/sort-value-normalizer.js';
import { VersionComparator } from '@/tools/text/transform/sort/values/version-comparator.js';

const FIRST_SUFFIX_EXPONENT = 1;

const NO_SUFFIX_EXPONENT = 0;

const ZERO_NUMERIC_VALUE = 0;

const NUMERIC_PATTERN: RegExp = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u;

const HUMAN_PATTERN: RegExp = /^(?<number>[+-]?(?:\d+\.?\d*|\.\d+))\s*(?<suffix>[KMGTPEZY]?)/iu;

const HUMAN_SUFFIXES = 'KMGTPEZY';

type SortValueFlag = 'dictionary' | 'generalNumeric' | 'humanNumeric'
  | 'ignoreCase' | 'ignoreNonPrinting' | 'numeric' | 'version';

/**
 * Compares sort values using text, numeric, human, and version modes.
 */
export class CompareSortValues {
  private readonly normalizer: SortValueNormalizer = new SortValueNormalizer();

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  private readonly versions: VersionComparator = new VersionComparator();

  /**
   * Handles the flag operation.
   *
   * @param input The input argument.
   * @param key The key input.
   * @returns The resulting value.
   */
  private static flag(input: Ro<SortInput>, key: SortValueFlag): boolean {
    return input[key] ?? false;
  }

  /**
   * Handles the general enabled operation.
   *
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  private static generalEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('g') ?? false) || CompareSortValues.flag(input, 'generalNumeric');
  }

  /**
   * Handles the human enabled operation.
   *
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  private static humanEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('h') ?? false) || CompareSortValues.flag(input, 'humanNumeric');
  }

  /**
   * Handles the numeric operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static numeric(value: string): number {
    const match: RegExpExecArray | null = NUMERIC_PATTERN.exec(value);
    return match === null ? ZERO_NUMERIC_VALUE : Number(match[SequenceIndexes.first]);
  }

  /**
   * Handles the numeric enabled operation.
   *
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  private static numericEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('n') ?? false) || CompareSortValues.flag(input, 'numeric');
  }

  /**
   * Handles the version enabled operation.
   *
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  private static versionEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('V') ?? false) || CompareSortValues.flag(input, 'version');
  }

  /**
   * Compares two values under the first active sort value mode.
   *
   * @param left The left input.
   * @param right The right input.
   * @param input The input argument.
   * @param spec The spec input.
   * @returns The resulting value.
   */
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
    return this.normalizer.normalize(
      left,
      input,
      spec,
    ).localeCompare(this.normalizer.normalize(
      right,
      input,
      spec,
    ));
  }

  /**
   * Compares two natural version strings.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  public versionCompare(left: string, right: string): number {
    return this.versions.compare(left, right);
  }

  /**
   * Handles the human numeric operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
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
}
