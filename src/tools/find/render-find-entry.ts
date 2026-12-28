import type { FindEntry } from './find-entry.js';
import type { FindEntryRendering } from './find-entry-rendering.js';
import type { FindMatchView } from './find-match-view.js';
import type { FindOptions } from './find-options.js';
import type { FindPrintfFormatting } from './find-printf-formatting.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Renders matched entries as requested paths or `-printf` strings. */
export class RenderFindEntry implements FindEntryRendering {
  private readonly printf: Ro<FindPrintfFormatting>;

  /** Creates a renderer using a printf formatter. */
  public constructor(printf: Ro<FindPrintfFormatting>) {
    this.printf = printf;
  }

  /** Renders one entry as its display path or printf output. */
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

  /** Renders all entries in parallel and optionally sorts output lines. */
  public async renderAll(
    ctx: Ro<RunContext>,
    entries: readonly Ro<FindEntry>[],
    options: Ro<FindOptions>,
  ): Promise<string[]> {
    const rendered: string[] = await ctx.tasks.map({
      items: entries,
      mapper: async (entry: Ro<FindEntry>): Promise<string> => await this.render(entry, options),
      signal: ctx.signal,
    });
    if (options.input.sort ?? true) {
      rendered.sort((left: string, right: string): number => left.localeCompare(right));
    }
    return rendered;
  }
}
