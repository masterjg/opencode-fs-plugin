import type { BigIntStats, Stats } from 'node:fs';
import {
  blockSize,
  ownerColumns,
  readEntries,
  recursiveLines,
  totalBlocks,
  withLink,
} from './ls-entries.js';
import {
  EIGHT,
  ELEVEN,
  FIVE,
  NUMBER_23,
  ONE,
  SIXTEEN,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  type Entry,
  type FileStats,
  type Input,
  inputSchema,
  type ListingCollector,
  type ListingPath,
  type ListingView,
} from './ls-types.js';
import {
  formatDate,
  modeString,
  num,
} from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { humanSize } from '../core/format.js';
import { mapLimit } from '../core/parallel.js';
import { OCTAL_111 } from '../core/numbers-base.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';

/** Render the timestamp column. @param date - Modification time. @param input - Tool input. @returns Timestamp column. */
const formatTime = (date: DeepReadonly<Date>, input: DeepReadonly<Input>): string => {
  if ((input.fullTime ?? false) || input.timeStyle === 'full-iso') {
    const iso: string = date.toISOString();
    return `${iso.slice(ZERO, TEN)} ${iso.slice(ELEVEN, NUMBER_23)}000000 +0000`;
  }
  if (input.timeStyle === 'long-iso') {
    return date.toISOString().slice(ZERO, SIXTEEN)
      .replace('T', ' ');
  }
  if (input.timeStyle === 'iso') {
    const iso: string = date.toISOString();
    return `${iso.slice(FIVE, TEN)} ${iso.slice(ELEVEN, SIXTEEN)}`;
  }
  return formatDate(date);
};

/** Render the long listing form of one entry. @param entry - Listing entry. @param input - Tool input. @param name - Rendered display name. @returns Long-format line. */
const optionalColumns = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string[] => [
  ...input.size ?? false ? [blockSize(entry.stats, input)] : [],
  ...input.inode ?? false ? [String(num(entry.stats.ino))] : [],
];

const displaySize = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(entry.stats.size));
  }
  return String(num(entry.stats.size));
};

const linkSuffix = (entry: DeepReadonly<Entry>): string => {
  if (typeof entry.link === 'undefined') {
    return '';
  }
  return ` -> ${entry.link}`;
};

const longEntry = async (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>, name: string): Promise<string> => {
  const parts: string[] = optionalColumns(entry, input);
  parts.push(modeString(entry.stats), String(num(entry.stats.nlink)).padStart(TWO));
  parts.push(...await ownerColumns(entry.stats, input));
  parts.push(displaySize(entry, input).padStart(EIGHT), formatTime(entry.stats.mtime, input));
  return `${parts.join(' ')} ${name}${linkSuffix(entry)}`;
};

/** Append the `-F` file type indicator. @param name - Entry name. @param stats - Entry stats. @param enabled - Whether the indicator is requested. @returns Classified name. */
const classify = (name: string, stats: DeepReadonly<FileStats>, enabled: boolean): string => {
  if (!enabled) {
    return name;
  }
  if (stats.isDirectory()) {
    return `${name}/`;
  }
  if (stats.isSymbolicLink()) {
    return `${name}@`;
  }
  if (stats.isFIFO()) {
    return `${name}|`;
  }
  if (stats.isSocket()) {
    return `${name}=`;
  }
  if (bitwiseAnd(num(stats.mode), OCTAL_111) !== ZERO) {
    return `${name}*`;
  }
  return name;
};

/** Renders the quoted, classified and slash-decorated display name. @param entry - Listing entry. @param input - Tool input. @returns Display name. */
const quotedName = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  if (input.quote ?? false) {
    return JSON.stringify(entry.name);
  }
  return entry.name;
};

const needsSlash = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>, classified: string): boolean =>
  (input.slash ?? false) && entry.stats.isDirectory() && !classified.endsWith('/');

const displayName = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  const classified: string = classify(
    quotedName(entry, input),
    entry.stats,
    input.classify ?? false,
  );
  return needsSlash(
    entry,
    input,
    classified,
  )
    ? `${classified}/`
    : classified;
};

/** Render one entry in short or long form. @param entry - Listing entry. @param input - Tool input. @returns Rendered line. */
const inlinePrefix = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  const inode: string = input.inode ?? false ? `${String(num(entry.stats.ino))} ` : '';
  const blocks: string = input.size ?? false ? `${blockSize(entry.stats, input)} ` : '';
  return `${inode}${blocks}`;
};

const flagValue = (value: boolean | undefined): boolean => value ?? false;

const simpleFormat = (input: DeepReadonly<Input>): boolean =>
  !(flagValue(input.long) || flagValue(input.numericIds) || flagValue(input.noOwner) || flagValue(input.noGroup));

const formatEntry = async (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): Promise<string> => {
  const name: string = displayName(entry, input);
  if (simpleFormat(input)) {
    return `${inlinePrefix(entry, input)}${name}`;
  }
  return await longEntry(
    entry,
    input,
    name,
  );
};

/** Render every entry in bounded parallel. @param entries - Listing entries. @param input - Tool input. @param concurrency - Parallel bound. @returns Rendered lines in input order. */
const formatEntries = async (
  entries: DeepReadonly<Entry[]>,
  input: DeepReadonly<Input>,
  concurrency: number,
): Promise<string[]> =>
  await mapLimit(
    entries,
    Math.max(ONE, concurrency),
    async (entry: DeepReadonly<Entry>): Promise<string> => await formatEntry(entry, input),
  );

/** Renders a directory listing, including its recursive children. @param view - Run context and tool input. @param listingPath - Requested path, resolved path, stats and depth. @param collector - Collector for recursive child entries. @returns Listing lines. */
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

/** Renders one requested path as listing lines. @param job - Run context, tool input, and the requested path. @returns Listing lines. */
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

/** Lists every requested path with ls output semantics. @param request - Run context and parsed ls input. @returns The ls result. */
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
  = 'List files and directories with Linux `ls` semantics (`-a`, `-A`, `-l`, `-h`, `-R`, `-d`, `-i`, `-F`, `-t`, `-S`, `-r`, `-1`, `-s`, `-n`, `-g`, `-o`, `-p`, `-Q`, `-v`, `-X`, `--time-style`, `--hide`, `--ignore`, `--group-directories-first`).';
export const lsTool: ToolSpec<Input> = {
  description: LS_DESCRIPTION,
  mutates: false,
  name: 'ls',
  pipeable: false,
  run: async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> =>
    await listRequest({ ctx, input }),
  schema: inputSchema,
};
