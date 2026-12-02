import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { pathsFrom } from "../core/aliases.js";
import { fromErrno } from "../core/errors.js";
import { formatDate, lookupGroup, lookupUser, modeString, num } from "../core/fsutil.js";
import { humanSize } from "../core/format.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { versionCompare } from "./sort.js";

const FIELDS = {
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
};

const Schema = Type.Object(
  {
    paths: FIELDS.list("Paths to list. Default: ['.']."),
    path: FIELDS.string("Alias for a single element of `paths`."),
    all: FIELDS.bool("Include hidden entries and `.`/`..` (`-a`)."),
    almostAll: FIELDS.bool("Include hidden entries but not `.`/`..` (`-A`)."),
    long: FIELDS.bool("Long listing (`-l`)."),
    human: FIELDS.bool("Human-readable sizes (`-h`)."),
    recursive: FIELDS.bool("List subdirectories recursively (`-R`)."),
    directory: FIELDS.bool("List directories themselves, not their contents (`-d`)."),
    inode: FIELDS.bool("Print inode numbers (`-i`)."),
    classify: FIELDS.bool("Append file type indicators (`-F`)."),
    size: FIELDS.bool("Print allocated block counts (`-s`)."),
    numericIds: FIELDS.bool("Use numeric uid/gid and long format (`-n`)."),
    noGroup: FIELDS.bool("Long format without group (`-g`)."),
    noOwner: FIELDS.bool("Long format without owner (`-o`)."),
    slash: FIELDS.bool("Append `/` to directories (`-p`)."),
    quote: FIELDS.bool("Quote names with C-style escapes (`-Q`)."),
    versionSort: FIELDS.bool("Natural version sort (`-v`)."),
    extensionSort: FIELDS.bool("Sort by extension (`-X`)."),
    fullTime: FIELDS.bool("Full ISO timestamps (`--full-time`)."),
    timeStyle: Type.Optional(
      Type.Union(
        [
          Type.Literal("full-iso"),
          Type.Literal("long-iso"),
          Type.Literal("iso"),
          Type.Literal("locale"),
        ],
        { description: "Timestamp style (`--time-style`)." },
      ),
    ),
    hide: FIELDS.list("Hide matching names (`--hide`)."),
    ignore: FIELDS.list("Ignore matching names (`--ignore`)."),
    groupDirectoriesFirst: FIELDS.bool("List directories before files (`--group-directories-first`)."),
    sortBy: Type.Optional(
      Type.Union([
        Type.Literal("name"),
        Type.Literal("size"),
        Type.Literal("time"),
        Type.Literal("none"),
      ], {
        description: "Sort key. Default: name.",
      }),
    ),
    reverse: FIELDS.bool("Reverse the sort order (`-r`)."),
    onePerLine: FIELDS.bool("One entry per line (`-1`)."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

interface Entry {
  name: string;
  full: string;
  stats: FileStats;
  link?: string;
}

interface ListingPath {
  readonly requested: string;
  readonly full: string;
  readonly stats: FileStats;
  readonly depth: number;
}

interface ListingView {
  readonly ctx: RunContext;
  readonly input: Input;
}

interface ListingDir {
  readonly requested: string;
  readonly entries: Entry[];
}

export const lsTool: ToolSpec<Input> = {
  name: "ls",
  description:
    "List files and directories with Linux `ls` semantics (`-a`, `-A`, `-l`, `-h`, `-R`, " +
    "`-d`, `-i`, `-F`, `-t`, `-S`, `-r`, `-1`, `-s`, `-n`, `-g`, `-o`, `-p`, `-Q`, `-v`, `-X`, " +
    "`--time-style`, `--hide`, `--ignore`, `--group-directories-first`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: Input) : Promise<ToolResult> {
    const paths: string[] = pathsFrom(input) ?? ["."];
    const blocks: string[] = [];
    for (const requested of paths) {
      const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
      await ctx.permission.assert([{ target, boundary: target.full }]);
      const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
      const entries: string[] = await collect(
        { ctx, input },
        { requested, full: target.full, stats, depth: 0 },
      );
      blocks.push(entries.join("\n"));
    }
    return textResult(blocks.filter((block: string): boolean => block.length > 0).join("\n\n"), { paths });
  },
};

/**
 * Renders one requested path as listing lines.
 *
 * @param view - Run context and tool input.
 * @param path - Requested path, resolved path, stats and depth.
 * @returns Listing lines.
 */
async function collect(view: ListingView, path: ListingPath): Promise<string[]> {
  if (path.stats.isDirectory() && view.input.directory !== true) return await directoryLines(view, path);
  const link: string | undefined = await symlinkTarget(path);
  return [
    await formatEntry({
      name: path.requested,
      full: path.full,
      stats: path.stats,
      ...(link === undefined ? {} : { link }),
    }, view.input),
  ];
}

/**
 * Reads a symlink target when the entry is a link.
 *
 * @param path - Entry path and stats.
 * @returns Link target, or undefined.
 */
async function symlinkTarget(path: Pick<ListingPath, "full" | "stats">): Promise<string | undefined> {
  return path.stats.isSymbolicLink() ? fs.readlink(path.full).catch((): undefined => undefined) : undefined;
}

/**
 * Renders a directory listing, including its recursive children.
 *
 * @param view - Run context and tool input.
 * @param path - Requested path, resolved path, stats and depth.
 * @returns Listing lines.
 */
async function directoryLines({ ctx, input }: ListingView, path: ListingPath): Promise<string[]> {
  const lines: string[] = input.recursive === true && path.depth > 0 ? [`${path.requested}:`] : [];
  const entries: Entry[] = await readEntries(path.full, input);
  if (input.long === true) lines.push(`total ${String(totalBlocks(entries))}`);
  lines.push(...(await formatEntries(
    entries,
    input,
    ctx.concurrency,
  )
                       ));
  lines.push(...(await recursiveLines({ ctx, input }, { requested: path.requested, entries }, path.depth)));
  return lines;
}

/**
 * Sum the allocated block counts of a listing.
 *
 * @param entries - Listing entries.
 * @returns Total blocks.
 */
function totalBlocks(entries: Entry[]): number {
  return entries.reduce((sum: number, entry: Entry): number => sum + num(entry.stats.blocks), 0);
}

/**
 * Renders the recursive subdirectory listings of a directory block.
 *
 * @param view - Run context and tool input.
 * @param dir - Parent path and its entries.
 * @param depth - Parent recursion depth.
 * @returns Child listing lines.
 */
async function recursiveLines(view: ListingView, dir: ListingDir, depth: number): Promise<string[]> {
  if (view.input.recursive !== true) return [];
  const lines: string[] = [];
  for (const entry of dir.entries) {
    if (!isRecursible(entry)) continue;
    lines.push("");
    lines.push(`${dir.requested === "." ? entry.name : `${dir.requested}/${entry.name}`}:`);
    lines.push(...(await collect(
      view,
      { requested: path.join(dir.requested, entry.name), full: entry.full, stats: entry.stats, depth: depth + 1 },
    )
                       ));
  }
  return lines;
}

/**
 * Check whether an entry is a subdirectory worth recursing into.
 *
 * @param entry - Directory entry.
 * @returns True for a real subdirectory.
 */
function isRecursible(entry: Entry): boolean {
  return entry.name !== "." && entry.name !== ".." && entry.stats.isDirectory();
}

/**
 * Read, filter and sort the entries of a directory.
 *
 * @param full - Directory path.
 * @param input - Tool input.
 * @returns Sorted entries.
 */
async function readEntries(full: string, input: Input): Promise<Entry[]> {
  const names: string[] = filterNames(await readNames(full), input);
  return sortEntries(await entryStats(full, names), input);
}

/**
 * Read the raw entry names of a directory.
 *
 * @param full - Directory path.
 * @returns Entry names.
 */
async function readNames(full: string): Promise<string[]> {
  try {
    return await fs.readdir(full);
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
}

/**
 * Apply the hidden-entry and hide/ignore filters.
 *
 * @param names - Raw entry names.
 * @param input - Tool input.
 * @returns Visible names.
 */
function filterNames(names: string[], input: Input): string[] {
  const hidden: picomatch.Matcher[] | undefined = input.hide?.map((pattern: string): picomatch.Matcher => picomatch(pattern, { dot: true }));
  const ignored: picomatch.Matcher[] | undefined = input.ignore?.map((pattern: string): picomatch.Matcher => picomatch(pattern, { dot: true }));
  return visibleNames(names, input).filter((name: string): boolean =>
    hidden?.some((match: picomatch.Matcher): boolean => match(name)) !== true &&
    ignored?.some((match: picomatch.Matcher): boolean => match(name)) !== true);
}

/**
 * Drop the hidden, `.` and `..` names the options exclude.
 *
 * @param names - Raw entry names.
 * @param input - Tool input.
 * @returns Names to stat.
 */
function visibleNames(names: string[], input: Input): string[] {
  if (input.all === true) {
    return [
      ".",
      "..",
      ...names,
    ];
  }
  if (input.almostAll === true) return names;
  return names.filter((name: string): boolean => !name.startsWith("."));
}

/**
 * Stat every name in bounded sequence, skipping vanished entries.
 *
 * @param full - Directory path.
 * @param names - Entry names.
 * @returns Entries in input order.
 */
async function entryStats(full: string, names: string[]): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (const name of names) {
    const target: string = path.join(full, name);
    let stats: FileStats;
    try {
      stats = await fs.lstat(target);
    } catch {
      continue;
    }
    entries.push(await entryFor({ name, full: target, stats }));
  }
  return entries;
}

/**
 * Completes one directory entry with its symlink target.
 *
 * @param entry - Entry without its link target.
 * @returns Entry with its symlink target.
 */
async function entryFor(entry: Entry): Promise<Entry> {
  const link: string | undefined = await symlinkTarget(entry);
  return { ...entry, ...(link === undefined ? {} : { link }) };
}

/**
 * Sort entries by the requested key.
 *
 * @param entries - Listing entries.
 * @param input - Tool input.
 * @returns Sorted entries.
 */
function sortEntries(entries: Entry[], input: Input): Entry[] {
  const sortBy: "name" | "size" | "time" | "none" = input.sortBy ?? "name";
  if (sortBy !== "none" || input.versionSort === true || input.extensionSort === true) {
    entries.sort((a: Entry, b: Entry): number => {
      if (input.extensionSort === true) {
        const extension: number = path.extname(a.name).localeCompare(path.extname(b.name));
        if (extension !== 0) return extension;
      } else if (input.versionSort === true) {
        return versionCompare(a.name, b.name);
      } else if (sortBy === "size") {
        return num(a.stats.size) - num(b.stats.size);
      } else if (sortBy === "time") {
        return num(a.stats.mtimeMs) - num(b.stats.mtimeMs);
      }
      return a.name.localeCompare(b.name);
    });
  }
  if (input.reverse === true) entries.reverse();
  if (input.groupDirectoriesFirst === true) {
    entries.sort((a: Entry, b: Entry): number => Number(b.stats.isDirectory()) - Number(a.stats.isDirectory()));
  }
  return entries;
}

/**
 * Format every entry in bounded parallel.
 *
 * @param entries - Listing entries.
 * @param input - Tool input.
 * @param concurrency - Parallel bound.
 * @returns Rendered lines in input order.
 */
async function formatEntries(entries: Entry[], input: Input, concurrency: number): Promise<string[]> {
  return mapLimit(
    entries,
    Math.max(1, concurrency),
    (entry: Entry): Promise<string> => formatEntry(entry, input),
  );
}

/**
 * Render one entry in short or long form.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @returns Rendered line.
 */
async function formatEntry(entry: Entry, input: Input): Promise<string> {
  const name: string = displayName(entry, input);
  if (input.long !== true && input.numericIds !== true && input.noOwner !== true && input.noGroup !== true) {
    const inode: string = input.inode === true ? `${String(num(entry.stats.ino))} ` : "";
    const blocks: string = input.size === true ? `${blockSize(entry.stats, input)} ` : "";
    return `${inode}${blocks}${name}`;
  }
  return await longEntry(
    entry,
    input,
    name,
  );
}

/**
 * Render the long listing form of one entry.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @param name - Rendered display name.
 * @returns Long-format line.
 */
async function longEntry(entry: Entry, input: Input, name: string): Promise<string> {
  const parts: string[] = [];
  if (input.size === true) parts.push(blockSize(entry.stats, input));
  if (input.inode === true) parts.push(String(num(entry.stats.ino)));
  parts.push(modeString(entry.stats), String(num(entry.stats.nlink)).padStart(2));
  await pushOwner(
    parts,
    entry.stats,
    input,
  );
  const size: string = input.human === true ? humanSize(num(entry.stats.size)) : String(num(entry.stats.size));
  parts.push(size.padStart(8), formatTime(entry.stats.mtime, input));
  const link: string = entry.link === undefined ? "" : ` -> ${entry.link}`;
  return `${parts.join(" ")} ${name}${link}`;
}

/**
 * Append the owner and group columns.
 *
 * @param parts - Long-format columns.
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns Resolves once the columns are appended.
 */
async function pushOwner(
  parts: string[],
  stats: FileStats,
  input: Input,
): Promise<void> {
  const numeric: boolean = input.numericIds === true;
  const owner: string = numeric ? String(num(stats.uid)) : await lookupUser(num(stats.uid));
  const group: string = numeric ? String(num(stats.gid)) : await lookupGroup(num(stats.gid));
  if (input.noOwner !== true) parts.push(owner);
  if (input.noGroup !== true) parts.push(group);
}

/**
 * Render the allocated-block column.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns Block count column.
 */
function blockSize(stats: FileStats, input: Input): string {
  return input.human === true
    ? humanSize(num(stats.blocks) * 512)
    : String(Math.ceil(num(stats.blocks) / 2));
}

/**
 * Render the timestamp column.
 *
 * @param date - Modification time.
 * @param input - Tool input.
 * @returns Timestamp column.
 */
function formatTime(date: Date, input: Input): string {
  if (input.fullTime === true || input.timeStyle === "full-iso") {
    const iso: string = date.toISOString();
    return `${iso.slice(0, 10)} ${iso.slice(11, 23)}000000 +0000`;
  }
  if (input.timeStyle === "long-iso") return date.toISOString().slice(0, 16).replace("T", " ");
  if (input.timeStyle === "iso") {
    const iso: string = date.toISOString();
    return `${iso.slice(5, 10)} ${iso.slice(11, 16)}`;
  }
  return formatDate(date);
}

/**
 * Renders the quoted, classified and slash-decorated display name.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @returns Display name.
 */
function displayName(entry: Entry, input: Input): string {
  const quoted: string = input.quote === true ? JSON.stringify(entry.name) : entry.name;
  const classified: string = classify(quoted, entry.stats, input.classify === true);
  if (input.slash === true && entry.stats.isDirectory() && !classified.endsWith("/")) return `${classified}/`;
  return classified;
}

/**
 * Append the `-F` file type indicator.
 *
 * @param name - Entry name.
 * @param stats - Entry stats.
 * @param enabled - Whether the indicator is requested.
 * @returns Classified name.
 */
function classify(name: string, stats: FileStats, enabled: boolean): string {
  if (!enabled) return name;
  if (stats.isDirectory()) return `${name}/`;
  if (stats.isSymbolicLink()) return `${name}@`;
  if (stats.isFIFO()) return `${name}|`;
  if (stats.isSocket()) return `${name}=`;
  if ((num(stats.mode) & 0o111) !== 0) return `${name}*`;
  return name;
}
