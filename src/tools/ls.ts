import type { BigIntStats, Stats } from 'node:fs';
import {
  type Entry,
  type Input,
  inputSchema,
  type ListingCollector,
  type ListingPath,
  type ListingView,
} from './ls-types.js';
import {
  formatEntries,
  formatEntry,
} from './ls-format.js';
import {
  readEntries,
  recursiveLines,
  totalBlocks,
  withLink,
} from './ls-entries.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';

/**
 * Renders a directory listing, including its recursive children.
 *
 * @param view - Run context and tool input.
 * @param listingPath - Requested path, resolved path, stats and depth.
 * @param collector - Collector for recursive child entries.
 * @returns Listing lines.
 */
const directoryLines = async (
  { ctx, input }: DeepReadonly<ListingView>,
  listingPath: DeepReadonly<ListingPath>,
  collector: ListingCollector,
): Promise<string[]> => {
  const lines: string[] = (input.recursive ?? false) && listingPath.depth > ZERO ? [`${listingPath.requested}:`] : [];
  const entries: Entry[] = await readEntries(listingPath.full, input);
  if (input.long ?? false) {
    lines.push(`total ${String(totalBlocks(entries))}`);
  }
  lines.push(...await formatEntries(
    entries,
    input,
    ctx.concurrency,
  ));
  lines.push(
    ...await recursiveLines(
      { ctx, input },
      { entries, requested: listingPath.requested },
      listingPath.depth,
      collector,
    ),
  );
  return lines;
};

/**
 * Renders one requested path as listing lines.
 *
 * @param job - Run context, tool input, and the requested path.
 * @returns Listing lines.
 */
const collect = async (job: DeepReadonly<{ path: ListingPath; view: ListingView }>): Promise<string[]> => {
  if (job.path.stats.isDirectory() && !(job.view.input.directory ?? false)) {
    return await directoryLines(
      job.view,
      job.path,
      collect,
    );
  }
  return [
    await formatEntry(
      await withLink({
        full: job.path.full,
        name: job.path.requested,
        stats: job.path.stats,
      }),
      job.view.input,
    ),
  ];
};

/**
 * Lists every requested path with ls output semantics.
 *
 * @param request - Run context and parsed ls input.
 * @returns The ls result.
 */
const listRequest = async ({ ctx, input }: DeepReadonly<{ ctx: RunContext; input: Input }>): Promise<ToolResult> => {
  const paths: string[] = pathsFrom(input) ?? ['.'];
  const blocks: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    blocks.push(
      (
        await collect({
          path: {
            depth: ZERO,
            full: target.full,
            requested,
            stats,
          },
          view: { ctx, input },
        })
      ).join('\n'),
    );
  });
  return textResult(blocks.filter((block: string): boolean => block.length > ZERO).join('\n\n'), { paths });
};
const LS_DESCRIPTION
  = 'List files and directories with Linux `ls` semantics (`-a`, `-A`, `-l`, `-h`, `-R`, `-d`, `-i`, `-F`, `-t`, '
    + '`-S`, `-r`, `-1`, `-s`, `-n`, `-g`, `-o`, `-p`, `-Q`, `-v`, `-X`, `--time-style`, `--hide`, `--ignore`, '
    + '`--group-directories-first`).';
export const lsTool: ToolSpec<Input> = {
  description: LS_DESCRIPTION,
  mutates: false,
  name: 'ls',
  pipeable: false,
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<Input>,
  ): Promise<ToolResult> => await listRequest({ ctx, input }),
  schema: inputSchema,
};
