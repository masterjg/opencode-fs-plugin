import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { Line as GrepLine } from './line.js';
import type { Match as GrepMatch } from './criteria/match.js';
import type { Options as GrepOptions } from './options.js';
import type { Run as GrepRun } from './run.js';
import { MatchGrepLine } from './criteria/match-grep-line.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

/** Searches one buffered file or stdin payload for grep matches. */
export class SearchGrepBuffer {
  private readonly matcher: MatchGrepLine = new MatchGrepLine();

  private readonly text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  private readonly zero: number = Digits.zero;

  /** Searches all rows of one buffer and reports emitted output. */
  public search(name: string, data: Buf, options: Ro<GrepOptions>): GrepMatch {
    if (data.includes(this.zero)) {
      const line: GrepLine = new GrepLine({
        name,
        options,
        rows: [],
      });
      const matched: boolean = line.freshRegex().test(data.toString('utf8'));
      if (matched) {
        return { lines: [`Binary file ${name} matches`], matched };
      }
      return { lines: [], matched };
    }
    const rows: readonly string[] = this.text.splitLines(data.toString('utf8'));
    const state: GrepRun = this.matcher.run(new GrepLine({
      name,
      options,
      rows,
    }));
    return {
      lines: [...state.lines],
      matched: state.matched,
    };
  }
}
