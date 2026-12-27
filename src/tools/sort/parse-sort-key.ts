import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortKeyParsing } from './sort-key-parsing.js';
import type { SortKeySpec } from './sort-key.js';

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

  private readonly regexGroups: RegexGroups = new NamedRegexGroups();

  /** Parses one GNU -k key expression. */
  public parse(value: string): SortKeySpec {
    const groups: Record<string, string> = this.keyGroups(value);
    return {
      ...this.range(groups),
      modifiers: this.modifierSet(groups),
    };
  }

  private keyGroups(value: string): Record<string, string> {
    const match: RegExpExecArray | null = this.keyPattern.exec(value);
    if (match === null) {
      throw new FsError(`invalid sort key: ${value}`, 'invalid');
    }
    return this.regexGroups.match(match);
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
