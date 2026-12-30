import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { MatchView as FindMatchView } from '@/tools/search/find/match-view.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import type { FormatFindPrintf } from '@/tools/search/find/expressions/format-find-printf.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Renders matched entries as requested paths or `-printf` strings.
 */
export class RenderFindEntry {
  private readonly printf: Ro<FormatFindPrintf>;

  /**
   * Creates a renderer using a printf formatter.
   *
   * @param printf The printf input.
   */
  public constructor(printf: Ro<FormatFindPrintf>) {
    this.printf = printf;
  }

  /**
   * Renders one entry as its display path or printf output.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async render(entry: Ro<FindEntry>, options: Ro<FindOptions>): Promise<string> {
    const format: string | undefined = options.input.printf;
    if (typeof format === 'undefined') {
      return entry.requested;
    }
    const view: Ro<FindMatchView> = {
      depth: entry.depth,
      display: entry.requested,
      full: entry.full,
      input: options.input,
      patterns: options.patterns,
      root: entry.root,
      stats: entry.stats,
    };
    return await this.printf.format(view, format);
  }

  /**
   * Renders all entries in parallel and optionally sorts output lines.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async renderAll(
    ctx: Ro<RunContext>,
    entries: readonly Ro<FindEntry>[],
    options: Ro<FindOptions>,
  ): Promise<string[]> {
    const rendered: string[] = await ctx.tasks.map({
      items: entries,

      /**
       * Handles the mapper operation.
       *
       * @param entry The entry input.
       * @returns The resulting value.
       */
      mapper: async (entry: Ro<FindEntry>): Promise<string> => await this.render(entry, options),
      signal: ctx.signal,
    });
    if (options.input.sort ?? true) {
      rendered.sort((left: string, right: string): number => left.localeCompare(right));
    }
    return rendered;
  }
}
