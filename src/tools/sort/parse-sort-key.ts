import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NamedRegexMatcher } from '@/core/support/regex/named-regex-matcher.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { RegexMatchExtracting } from '@/core/support/regex/regex-match-extracting.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortKeyParsing } from './sort-key-parsing.js';
import type { SortKeySpec } from './sort-key-spec.js';

const KEY_PATTERN: RegExp = new RegExp(
  [
    '^(?<startField>\\d+)(?:\\.(?<startChar>\\d+))?',
    '(?:,(?<endField>\\d+)(?:\\.(?<endChar>\\d+))?)?',
    '(?<modifiers>[bdfghiMnrV]*)$',
  ].join(''),
  'u',
);

type SortKeyRange = Pick<SortKeySpec, 'endChar' | 'endField' | 'startChar' | 'startField'>;

/** Parses GNU -k sort key expressions. */
export class ParseSortKey implements SortKeyParsing {
  private readonly keyPattern: RegExp = KEY_PATTERN;

  private readonly matcher: Ro<RegexMatchExtracting> = new NamedRegexMatcher();

  private readonly regexGroups: RegexGroups = new NamedRegexGroups();

  /** Parses one GNU -k key expression. */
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

  private modifierSet(groups: Ro<Record<string, string>>): ReadonlySet<string> {
    return new Set(this.regexGroups.text(
      groups,
      'modifiers',
      '',
    ).split(''));
  }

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
