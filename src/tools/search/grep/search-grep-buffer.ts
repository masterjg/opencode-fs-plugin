import type { Buf } from '@/core/readonly/buf.js';
import { Line as GrepLine } from '@/tools/search/grep/line.js';
import type { Match as GrepMatch } from '@/tools/search/grep/criteria/match.js';
import type { Options as GrepOptions } from '@/tools/search/grep/options.js';
import type { Run as GrepRun } from '@/tools/search/grep/run.js';
import { MatchGrepLine } from '@/tools/search/grep/criteria/match-grep-line.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const NUL_BYTE = 0;

/**
 * Searches one buffered file or stdin payload for grep matches.
 */
export class SearchGrepBuffer {
  private readonly matcher: MatchGrepLine = new MatchGrepLine();

  private readonly text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  /**
   * Searches all rows of one buffer and reports emitted output.
   *
   * @param name The name input.
   * @param data The data input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public search(name: string, data: Buf, options: Ro<GrepOptions>): GrepMatch {
    if (data.includes(NUL_BYTE)) {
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
