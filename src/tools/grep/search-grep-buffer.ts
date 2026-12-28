import type { Buf } from '@/core/support/readonly/buf.js';
import { GrepLine } from './grep-line.js';
import type { GrepMatch } from './grep-match.js';
import type { GrepOptions } from './grep-options.js';
import type { GrepRun } from './grep-run.js';
import { MatchGrepLine } from './match-grep-line.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Searches one buffered file or stdin payload for grep matches. */
export class SearchGrepBuffer {
  private readonly matcher: MatchGrepLine = new MatchGrepLine();

  private readonly text: TextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  private readonly zero: number = ZERO;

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
