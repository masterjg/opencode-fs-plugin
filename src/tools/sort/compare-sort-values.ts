import { EIGHT } from '@/core/support/numbers/eight.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key.js';
import type { SortValueComparing } from './sort-value-comparing.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NON_PRINTING_LAST = 31;
const DELETE_CODEPOINT = 127;
const VERTICAL_TAB = 11;
const NUMERIC_PATTERN: RegExp = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u;
const HUMAN_PATTERN: RegExp = /^(?<number>[+-]?(?:\d+\.?\d*|\.\d+))\s*(?<suffix>[KMGTPEZY]?)/iu;
const VERSION_PART_PATTERN: RegExp = /\d+|\D+/gu;
const DIGITS_PATTERN: RegExp = /^\d+$/u;
const NON_PRINTING: RegExp = new RegExp(
  `[${String.fromCharCode(ZERO)}-${String.fromCharCode(EIGHT)}`
  + `${String.fromCharCode(VERTICAL_TAB)}-${String.fromCharCode(NON_PRINTING_LAST)}`
  + `${String.fromCharCode(DELETE_CODEPOINT)}]`,
  'gu',
);
const NON_DICTIONARY: RegExp = /[^A-Za-z0-9\s]/gu;
const HUMAN_SUFFIXES = 'KMGTPEZY';

type SortValueFlag = 'dictionary' | 'generalNumeric' | 'humanNumeric'
  | 'ignoreCase' | 'ignoreNonPrinting' | 'numeric' | 'version';

/** Compares sort values using text, numeric, human, and version modes. */
export class CompareSortValues implements SortValueComparing {
  private readonly humanSuffixes: string = HUMAN_SUFFIXES;

  private readonly nonDictionary: RegExp = NON_DICTIONARY;

  private readonly nonPrinting: RegExp = NON_PRINTING;

  private readonly one: number = ONE;

  private readonly regexGroups: RegexGroups = new NamedRegexGroups();

  private readonly zero: number = ZERO;

  private static flag(input: Ro<SortInput>, key: SortValueFlag): boolean {
    return input[key] ?? false;
  }

  private static foldCase(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
  ): string {
    const enabled: boolean = (spec?.modifiers.has('f') ?? false)
      || CompareSortValues.flag(input, 'ignoreCase');
    return enabled ? value.toLowerCase() : value;
  }

  private static generalEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('g') ?? false) || CompareSortValues.flag(input, 'generalNumeric');
  }

  private static humanEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('h') ?? false) || CompareSortValues.flag(input, 'humanNumeric');
  }

  private static numericEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('n') ?? false) || CompareSortValues.flag(input, 'numeric');
  }

  private static versionEnabled(input: Ro<SortInput>, spec: Ro<SortKeySpec> | undefined): boolean {
    return (spec?.modifiers.has('V') ?? false) || CompareSortValues.flag(input, 'version');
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
      return this.numeric(left) - this.numeric(right);
    }
    if (CompareSortValues.humanEnabled(input, spec)) {
      return this.humanNumeric(left) - this.humanNumeric(right);
    }
    if (CompareSortValues.numericEnabled(input, spec)) {
      return this.numeric(left) - this.numeric(right);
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
    for (let index: number = this.zero; index < length; index += this.one) {
      const result: number = this.versionPart(leftParts[index], rightParts[index]);
      if (result !== this.zero) {
        return result;
      }
    }
    return this.zero;
  }

  private humanNumeric(value: string): number {
    const match: RegExpExecArray | null = HUMAN_PATTERN.exec(value);
    if (match === null) {
      return this.zero;
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    const suffix: string = this.regexGroups.text(
      groups,
      'suffix',
      '',
    ).toUpperCase();
    const exponent: number = suffix === ''
      ? this.zero
      : this.humanSuffixes.indexOf(suffix) + this.one;
    const factor: number = KIBIBYTE ** exponent;
    return Number(groups.number) * factor;
  }

  private normalize(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
  ): string {
    const withoutNonPrinting: string = this.removeNonPrinting(
      value,
      input,
      spec,
    );
    const withoutSymbols: string = this.removeNonDictionary(
      withoutNonPrinting,
      input,
      spec,
    );
    return CompareSortValues.foldCase(
      withoutSymbols,
      input,
      spec,
    );
  }

  private numeric(value: string): number {
    const match: RegExpExecArray | null = NUMERIC_PATTERN.exec(value);
    return match === null ? this.zero : Number(match[this.zero]);
  }

  private removeNonDictionary(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
  ): string {
    const enabled: boolean = (spec?.modifiers.has('d') ?? false)
      || CompareSortValues.flag(input, 'dictionary');
    return enabled ? value.replaceAll(this.nonDictionary, '') : value;
  }

  private removeNonPrinting(
    value: string,
    input: Ro<SortInput>,
    spec: Ro<SortKeySpec> | undefined,
  ): string {
    const enabled: boolean = (spec?.modifiers.has('i') ?? false)
      || CompareSortValues.flag(input, 'ignoreNonPrinting');
    return enabled ? value.replaceAll(this.nonPrinting, '') : value;
  }

  private versionPart(left: string | undefined, right: string | undefined): number {
    if (typeof left === 'undefined') {
      return -this.one;
    }
    if (typeof right === 'undefined') {
      return this.one;
    }
    if (DIGITS_PATTERN.test(left) && DIGITS_PATTERN.test(right)) {
      return Number(left) - Number(right);
    }
    return left.localeCompare(right);
  }
}
