import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const EMPTY = '';
const FORMAT_PATTERN: RegExp = /\\(?<escaped>[\s\S])|%(?<token>[\s\S])?/gu;
const PERCENT = '%';

/** Renders printf-style stat format strings with escapes and percent tokens. */
export class StatFormatParser {
  private readonly groups: Ro<RegexGroups>;

  private readonly text: Ro<TextUtilities>;

  /** Creates a parser from text and regex-group helpers. */
  public constructor(text: Ro<TextUtilities>, groups: Ro<RegexGroups>) {
    this.groups = groups;
    this.text = text;
  }

  /** Renders a format string with escapes and token substitutions. */
  public render(format: string, values: Ro<ReadonlyMap<string, string>>): string {
    let output: string = EMPTY;
    let index: number = ZERO;
    for (const match of format.matchAll(FORMAT_PATTERN)) {
      const start: number = match.index;
      output += format.slice(index, start);
      output += this.renderMatch(match, values);
      index = start + match[ZERO].length;
    }
    return output + format.slice(index);
  }

  /** Renders one matched escape or percent token. */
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
