import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NamedRegexMatcher } from '@/core/regex/named-regex-matcher.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const KEY_PATTERN: RegExp = new RegExp(
  [
    '^(?<startField>\\d+)(?:\\.(?<startChar>\\d+))?',
    '(?:,(?<endField>\\d+)(?:\\.(?<endChar>\\d+))?)?',
    '(?<modifiers>[bdfghiMnrV]*)$',
  ].join(''),
  'u',
);

type SortKeyRange = Pick<SortKeySpec, 'endChar' | 'endField' | 'startChar' | 'startField'>;

/**
 * Parses GNU -k sort key expressions.
 */
export class ParseSortKey {
  private readonly keyPattern: RegExp = KEY_PATTERN;

  private readonly matcher: NamedRegexMatcher = new NamedRegexMatcher();

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  /**
   * Parses one GNU -k key expression.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public parse(value: string): SortKeySpec {
    const groups: Record<string, string> = this.matcher.match(
      this.keyPattern,
      value,
      `invalid sort key: ${value}`,
    );
    return {
      ...this.range(groups),
      modifiers: this.modifierSet(groups),
    };
  }

  /**
   * Handles the modifier set operation.
   *
   * @param groups The groups input.
   * @returns The resulting value.
   */
  private modifierSet(groups: Ro<Record<string, string>>): ReadonlySet<string> {
    return new Set(this.regexGroups.text(
      groups,
      'modifiers',
      '',
    ).split(''));
  }

  /**
   * Handles the range operation.
   *
   * @param groups The groups input.
   * @returns The resulting value.
   */
  private range(groups: Ro<Record<string, string>>): SortKeyRange {
    const startChar: string = this.regexGroups.text(
      groups,
      'startChar',
      '',
    );
    const endField: string = this.regexGroups.text(
      groups,
      'endField',
      '',
    );
    const endChar: string = this.regexGroups.text(
      groups,
      'endChar',
      '',
    );
    const startField: string = this.regexGroups.text(
      groups,
      'startField',
      '',
    );
    return {
      ...startChar === '' ? {} : { startChar: Number(startChar) },
      ...endField === '' ? {} : { endField: Number(endField) },
      ...endChar === '' ? {} : { endChar: Number(endChar) },
      startField: Number(startField),
    };
  }
}
