import type { BigIntStats, Stats } from 'node:fs';
import {
  type Ctx,
  type RunContext,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  type Entry,
  type Input,
  inputSchema,
  type ListingCollector,
  type ListingPath,
  type ListingView,
} from './ls-types.js';
import { formatEntries, formatEntry } from './ls-format.js';
import {
  readEntries,
  recursiveLines,
  totalBlocks,
  withLink,
} from './ls-entries.js';
import { eachSequential } from '../core/sequential.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
import { ZERO } from '../core/numbers.js';
const directoryLines = async (
  { ctx, input }: Ro<ListingView>,
  listingPath: Ro<ListingPath>,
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
const collect = async (job: Ro<{ path: ListingPath; view: ListingView }>): Promise<string[]> => {
  if (job.path.stats.isDirectory() && !(job.view.input.directory ?? false)) {
    return await directoryLines(
      job.view,
      job.path,
      collect,
    );
  }
  return [
    await formatEntry(
      await withLink({ ...{ full: job.path.full, name: job.path.requested }, ...{ stats: job.path.stats } }),
      job.view.input,
    ),
  ];
};
const listRequest = async ({ ctx, input }: Ro<{ ctx: RunContext; input: Input }>): ToolPromise => {
  const paths: string[] = pathsFrom(input) ?? ['.'];
  const blocks: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    blocks.push(
      (
        await collect({
          path: { ...{ depth: ZERO, full: target.full }, ...{ requested, stats } },
          view: { ctx, input },
        })
      ).join('\n'),
    );
  });
  return textResult(blocks.filter((block: string): boolean => block.length > ZERO).join('\n\n'), { paths });
};
const LS_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ikxpc3QgZmlsZXMgYW5kIGRpcmVjdG9yaWVzIHdpdGggTGludXggYGxzYCBzZW1hbnRpY3MgKGAtYWAs
  IGAtQWAsIGAtbGAsIGAtaGAsIGAtUmAsIGAtZGAsIGAtaWAsIGAtRmAsIGAtdGAsIGAtU2AsIGAtcmAsIGAtMWAsIGAtc2AsIGAt
  bmAsIGAtZ2AsIGAtb2AsIGAtcGAsIGAtUWAsIGAtdmAsIGAtWGAsIGAtLXRpbWUtc3R5bGVgLCBgLS1oaWRlYCwgYC0taWdub3Jl
  YCwgYC0tZ3JvdXAtZGlyZWN0b3JpZXMtZmlyc3RgKS4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6ImxzIiwicGlwZWFibGUiOmZh
  bHNlfQ==
`;
export const lsTool: ToolSpec<Input> = toolSpec<Input>(LS_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => await listRequest({ ctx, input }),
]);
