import type { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const EMPTY = '';

const FORMAT_PATTERN: RegExp = /\\(?<escaped>[\s\S])|%(?<token>[\s\S])?/gu;

const PERCENT = '%';

/**
 * Renders printf-style stat format strings with escapes and percent tokens.
 */
export class FormatParser {
  private readonly groups: Ro<NamedRegexGroups>;

  private readonly text: Ro<UnicodeTextUtilities>;

  /**
   * Creates a parser from text and regex-group helpers.
   *
   * @param text The text input.
   * @param groups The groups input.
   */
  public constructor(text: Ro<UnicodeTextUtilities>, groups: Ro<NamedRegexGroups>) {
    this.groups = groups;
    this.text = text;
  }

  /**
   * Renders a format string with escapes and token substitutions.
   *
   * @param format The format input.
   * @param values The values input.
   * @returns The resulting value.
   */
  public render(format: string, values: Ro<ReadonlyMap<string, string>>): string {
    let output: string = EMPTY;
    let index: number = SequenceIndexes.first;
    for (const match of format.matchAll(FORMAT_PATTERN)) {
      const start: number = match.index;
      output += format.slice(index, start);
      output += this.renderMatch(match, values);
      index = start + match[SequenceIndexes.first].length;
    }
    return output + format.slice(index);
  }

  /**
   * Renders one matched escape or percent token.
   *
   * @param match The match input.
   * @param values The values input.
   * @returns The resulting value.
   */
  private renderMatch(
    match: Ro<RegExpExecArray>,
    values: Ro<ReadonlyMap<string, string>>,
  ): string {
    const groups: Record<string, string> = this.groups.match(match);
    const escaped: string = this.groups.text(
      groups,
      'escaped',
      EMPTY,
    );
    if (escaped !== EMPTY) {
      return this.text.decodeCharEscape(escaped);
    }
    const token: string = this.groups.text(
      groups,
      'token',
      EMPTY,
    );
    if (token === EMPTY || token === PERCENT) {
      return PERCENT;
    }
    return values.get(token) ?? `${PERCENT}${token}`;
  }
}
