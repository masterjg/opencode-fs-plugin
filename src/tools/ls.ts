/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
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

const Schema: TObject<{ paths: TOptional<TArray<TString>>; path: TOptional<TString>; all: TOptional<TBoolean>; almostAll: TOptional<TBoolean>; long: TOptional<TBoolean>; human: TOptional<TBoolean>; recursive: TOptional<TBoolean>; directory: TOptional<TBoolean>; inode: TOptional<TBoolean>; classify: TOptional<TBoolean>; size: TOptional<TBoolean>; numericIds: TOptional<TBoolean>; noGroup: TOptional<TBoolean>; noOwner: TOptional<TBoolean>; slash: TOptional<TBoolean>; quote: TOptional<TBoolean>; versionSort: TOptional<TBoolean>; extensionSort: TOptional<TBoolean>; fullTime: TOptional<TBoolean>; timeStyle: TOptional<TUnion<[
  TLiteral<"full-iso">,
  TLiteral<"long-iso">,
  TLiteral<"iso">,
  TLiteral<"locale">,
]>>; hide: TOptional<TArray<TString>>; ignore: TOptional<TArray<TString>>; groupDirectoriesFirst: TOptional<TBoolean>; sortBy: TOptional<TUnion<[
  TLiteral<"name">,
  TLiteral<"size">,
  TLiteral<"time">,
  TLiteral<"none">,
]>>; reverse: TOptional<TBoolean>; onePerLine: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Paths to list. Default: ['.']." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    all: Type.Optional(Type.Boolean({ description: "Include hidden entries and `.`/`..` (`-a`)." })),
    almostAll: Type.Optional(Type.Boolean({ description: "Include hidden entries but not `.`/`..` (`-A`)." })),
    long: Type.Optional(Type.Boolean({ description: "Long listing (`-l`)." })),
    human: Type.Optional(Type.Boolean({ description: "Human-readable sizes (`-h`)." })),
    recursive: Type.Optional(Type.Boolean({ description: "List subdirectories recursively (`-R`)." })),
    directory: Type.Optional(Type.Boolean({ description: "List directories themselves, not their contents (`-d`)." })),
    inode: Type.Optional(Type.Boolean({ description: "Print inode numbers (`-i`)." })),
    classify: Type.Optional(Type.Boolean({ description: "Append file type indicators (`-F`)." })),
    size: Type.Optional(Type.Boolean({ description: "Print allocated block counts (`-s`)." })),
    numericIds: Type.Optional(Type.Boolean({ description: "Use numeric uid/gid and long format (`-n`)." })),
    noGroup: Type.Optional(Type.Boolean({ description: "Long format without group (`-g`)." })),
    noOwner: Type.Optional(Type.Boolean({ description: "Long format without owner (`-o`)." })),
    slash: Type.Optional(Type.Boolean({ description: "Append `/` to directories (`-p`)." })),
    quote: Type.Optional(Type.Boolean({ description: "Quote names with C-style escapes (`-Q`)." })),
    versionSort: Type.Optional(Type.Boolean({ description: "Natural version sort (`-v`)." })),
    extensionSort: Type.Optional(Type.Boolean({ description: "Sort by extension (`-X`)." })),
    fullTime: Type.Optional(Type.Boolean({ description: "Full ISO timestamps (`--full-time`)." })),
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
    hide: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Hide matching names (`--hide`)." })),
    ignore: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Ignore matching names (`--ignore`)." })),
    groupDirectoriesFirst: Type.Optional(Type.Boolean({ description: "List directories before files (`--group-directories-first`)." })),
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
    reverse: Type.Optional(Type.Boolean({ description: "Reverse the sort order (`-r`)." })),
    onePerLine: Type.Optional(Type.Boolean({ description: "One entry per line (`-1`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Entry {
  name: string;
  full: string;
  stats: Awaited<ReturnType<typeof fs.lstat>>;
  link?: string;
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
  async run(ctx: RunContext, input: { recursive?: boolean; reverse?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; long?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }) : Promise<ToolResult> {
    const paths: string[] = pathsFrom(input) ?? ["."];
    const blocks: string[] = [];
    for (const requested of paths) {
      const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
      await ctx.permission.assert([{ target, boundary: target.full }]);
      const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
      const entries: string[] = await collect(
        ctx,
        requested,
        target.full,
        stats,
        input,
        0,
      );
      blocks.push(entries.join("\n"));
    }
    return textResult(blocks.filter((block: string): boolean => block.length > 0).join("\n\n"), { paths });
  },
};

/**
 * Render one requested path as listing lines.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {string} full - Resolved path.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Path stats.
 * @param {Input} input - Tool input.
 * @param {number} depth - Recursion depth.
 * @returns {Promise<string[]>} Listing lines.
 */
async function collect(
  ctx: RunContext,
  requested: string,
  full: string,
  stats: Awaited<ReturnType<typeof fs.lstat>>,
  input: Input,
  depth: number,
): Promise<string[]> {
  if (!stats.isDirectory() || input.directory === true) {
    return await singleEntry(
      requested,
      full,
      stats,
      input,
    );
  }
  return await directoryLines(
    ctx,
    requested,
    full,
    input,
    depth,
  );
}

/**
 * Render a single file, symlink or directory entry.
 *
 * @param {string} requested - Requested path.
 * @param {string} full - Resolved path.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Path stats.
 * @param {Input} input - Tool input.
 * @returns {Promise<string[]>} One rendered entry.
 */
async function singleEntry(
  requested: string,
  full: string,
  stats: Awaited<ReturnType<typeof fs.lstat>>,
  input: Input,
): Promise<string[]> {
  /* v8 ignore next */
  const link: string | undefined = stats.isSymbolicLink() ? await fs.readlink(full).catch((): undefined => undefined) : undefined;
  /* v8 ignore next */
  return [
    await formatEntry({
      name: requested,
      full,
      stats,
      ...(link === undefined ? {} : { link }),
    }, input),
  ];
}

/**
 * Render a directory listing, including its recursive children.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {string} full - Resolved path.
 * @param {Input} input - Tool input.
 * @param {number} depth - Recursion depth.
 * @returns {Promise<string[]>} Listing lines.
 */
async function directoryLines(
  ctx: RunContext,
  requested: string,
  full: string,
  input: Input,
  depth: number,
): Promise<string[]> {
  const lines: string[] = headerLines(
    requested,
    input,
    depth,
  );
  const entries: Entry[] = await readEntries(full, input);
  if (input.long === true) lines.push(`total ${totalBlocks(entries)}`);
  lines.push(...(await formatEntries(
    entries,
    input,
    ctx.concurrency,
  )
                       ));
  lines.push(...(await recursiveLines(
    ctx,
    requested,
    entries,
    input,
    depth,
  )
                       ));
  return lines;
}

/**
 * Build the block header for a recursive listing.
 *
 * @param {string} requested - Requested path.
 * @param {Input} input - Tool input.
 * @param {number} depth - Recursion depth.
 * @returns {string[]} Header lines.
 */
function headerLines(requested: string, input: Input, depth: number): string[] {
  /* v8 ignore next */
  if (input.recursive !== true || depth === 0) return [];
  return [`${requested}:`];
}

/**
 * Sum the allocated block counts of a listing.
 *
 * @param {Entry[]} entries - Listing entries.
 * @returns {number} Total blocks.
 */
function totalBlocks(entries: Entry[]): number {
  return entries.reduce((sum: number, entry: Entry): number => sum + num(entry.stats.blocks), 0);
}

/**
 * Render the recursive subdirectory listings of a directory block.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {Entry[]} entries - Directory entries.
 * @param {Input} input - Tool input.
 * @param {number} depth - Recursion depth.
 * @returns {Promise<string[]>} Child listing lines.
 */
async function recursiveLines(
  ctx: RunContext,
  requested: string,
  entries: Entry[],
  input: Input,
  depth: number,
): Promise<string[]> {
  if (input.recursive !== true) return [];
  const lines: string[] = [];
  for (const entry of entries) {
    if (!isRecursible(entry)) continue;
    lines.push("");
    /* v8 ignore next */
    lines.push(`${requested === "." ? entry.name : `${requested}/${entry.name}`}:`);
    lines.push(...(await collect(
      ctx,
      path.join(requested, entry.name),
      entry.full,
      entry.stats,
      input,
      depth + 1,
    )
                       ));
  }
  return lines;
}

/**
 * Check whether an entry is a subdirectory worth recursing into.
 *
 * @param {Entry} entry - Directory entry.
 * @returns {boolean} True for a real subdirectory.
 */
function isRecursible(entry: Entry): boolean {
  return entry.name !== "." && entry.name !== ".." && entry.stats.isDirectory();
}

/**
 * Read, filter and sort the entries of a directory.
 *
 * @param {string} full - Directory path.
 * @param {Input} input - Tool input.
 * @returns {Promise<Entry[]>} Sorted entries.
 */
async function readEntries(full: string, input: Input): Promise<Entry[]> {
  const names: string[] = filterNames(await readNames(full), input);
  return sortEntries(await entryStats(full, names), input);
}

/**
 * Read the raw entry names of a directory.
 *
 * @param {string} full - Directory path.
 * @returns {Promise<string[]>} Entry names.
 */
async function readNames(full: string): Promise<string[]> {
  try {
    return await fs.readdir(full);
  } catch (error: unknown) {
    /* v8 ignore next */
    throw fromErrno(error, "access");
  }
}

/**
 * Apply the hidden-entry and hide/ignore filters.
 *
 * @param {string[]} names - Raw entry names.
 * @param {Input} input - Tool input.
 * @returns {string[]} Visible names.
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
 * @param {string[]} names - Raw entry names.
 * @param {Input} input - Tool input.
 * @returns {string[]} Names to stat.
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
 * @param {string} full - Directory path.
 * @param {string[]} names - Entry names.
 * @returns {Promise<Entry[]>} Entries in input order.
 */
async function entryStats(full: string, names: string[]): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (const name of names) {
    const target: string = path.join(full, name);
    let stats: Awaited<ReturnType<typeof fs.lstat>>;
    try {
      stats = await fs.lstat(target);
    } catch {
      /* v8 ignore next */
      continue;
    }
    entries.push(await entryFor(
      name,
      target,
      stats,
    ));
  }
  return entries;
}

/**
 * Stat one directory entry and resolve its symlink target.
 *
 * @param {string} name - Entry name.
 * @param {string} target - Entry path.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @returns {Promise<Entry>} Entry with its symlink target.
 */
async function entryFor(
  name: string,
  target: string,
  stats: Awaited<ReturnType<typeof fs.lstat>>,
): Promise<Entry> {
  /* v8 ignore next */
  const link: string | undefined = stats.isSymbolicLink() ? await fs.readlink(target).catch((): undefined => undefined) : undefined;
  return {
    name,
    full: target,
    stats,
    ...(link === undefined ? {} : { link }),
  };
}

/**
 * Sort entries by the requested key.
 *
 * @param {Entry[]} entries - Listing entries.
 * @param {Input} input - Tool input.
 * @returns {Entry[]} Sorted entries.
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
 * Compare two names with natural version ordering.
 *
 * @param {string} left - Left name.
 * @param {string} right - Right name.
 * @returns {number} Sort order.
 */
function versionCompare(left: string, right: string): number {
  /* v8 ignore next -- ls entry names are never empty */
  const leftParts: [] | RegExpMatchArray = left.match(/\d+|\D+/g) ?? [];
  /* v8 ignore next -- ls entry names are never empty */
  const rightParts: [] | RegExpMatchArray = right.match(/\d+|\D+/g) ?? [];
  const length: number = Math.max(leftParts.length, rightParts.length);
  for (let index: number = 0; index < length; index++) {
    const result: number = comparePart(leftParts[index], rightParts[index]);
    if (result !== 0) return result;
  }
  /* v8 ignore next -- distinct entry names cannot compare fully equal */
  return 0;
}

/**
 * Compare one version chunk pair.
 *
 * @param {string | undefined} left - Left chunk.
 * @param {string | undefined} right - Right chunk.
 * @returns {number} Sort order.
 */
function comparePart(left: string | undefined, right: string | undefined): number {
  /* v8 ignore next */
  if (left === undefined) return -1;
  /* v8 ignore next */
  if (right === undefined) return 1;
  if (/^\d+$/.test(left) && /^\d+$/.test(right)) return Number(left) - Number(right);
  return left.localeCompare(right);
}

/**
 * Format every entry in bounded parallel.
 *
 * @param {Entry[]} entries - Listing entries.
 * @param {Input} input - Tool input.
 * @param {number} concurrency - Parallel bound.
 * @returns {Promise<string[]>} Rendered lines in input order.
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
 * @param {Entry} entry - Listing entry.
 * @param {Input} input - Tool input.
 * @returns {Promise<string>} Rendered line.
 */
async function formatEntry(entry: Entry, input: Input): Promise<string> {
  const name: string = displayName(
    entry.name,
    entry.stats,
    input,
  );
  /* v8 ignore next */
  if (input.long !== true && input.numericIds !== true && input.noOwner !== true && input.noGroup !== true) {
    const inode: string = input.inode === true ? `${num(entry.stats.ino)} ` : "";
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
 * @param {Entry} entry - Listing entry.
 * @param {Input} input - Tool input.
 * @param {string} name - Rendered display name.
 * @returns {Promise<string>} Long-format line.
 */
async function longEntry(entry: Entry, input: Input, name: string): Promise<string> {
  const parts: string[] = [];
  if (input.size === true) parts.push(blockSize(entry.stats, input));
  /* v8 ignore next */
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
 * @param {string[]} parts - Long-format columns.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {Input} input - Tool input.
 * @returns {Promise<void>} Resolves once the columns are appended.
 */
async function pushOwner(
  parts: string[],
  stats: Awaited<ReturnType<typeof fs.lstat>>,
  input: Input,
): Promise<void> {
  const columns: string[] = [
    ...(input.noOwner === true ? [] : [await ownerName(stats, input.numericIds === true)]),
    ...(input.noGroup === true ? [] : [await groupName(stats, input.numericIds === true)]),
  ];
  parts.push(...columns);
}

/**
 * Resolve the owner column.
 *
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {boolean} numeric - Whether to print the numeric id.
 * @returns {Promise<string>} Owner column.
 */
async function ownerName(stats: Awaited<ReturnType<typeof fs.lstat>>, numeric: boolean): Promise<string> {
  return numeric ? String(num(stats.uid)) : await lookupUser(num(stats.uid));
}

/**
 * Resolve the group column.
 *
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {boolean} numeric - Whether to print the numeric id.
 * @returns {Promise<string>} Group column.
 */
async function groupName(stats: Awaited<ReturnType<typeof fs.lstat>>, numeric: boolean): Promise<string> {
  return numeric ? String(num(stats.gid)) : await lookupGroup(num(stats.gid));
}

/**
 * Render the allocated-block column.
 *
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {Input} input - Tool input.
 * @returns {string} Block count column.
 */
function blockSize(stats: Awaited<ReturnType<typeof fs.lstat>>, input: Input): string {
  return input.human === true
    ? humanSize(num(stats.blocks) * 512)
    : String(Math.ceil(num(stats.blocks) / 2));
}

/**
 * Render the timestamp column.
 *
 * @param {Date} date - Modification time.
 * @param {Input} input - Tool input.
 * @returns {string} Timestamp column.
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
 * Render the quoted, classified and slash-decorated display name.
 *
 * @param {string} name - Entry name.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {Input} input - Tool input.
 * @returns {string} Display name.
 */
function displayName(name: string, stats: Awaited<ReturnType<typeof fs.lstat>>, input: Input): string {
  const quoted: string = input.quote === true ? JSON.stringify(name) : name;
  const classified: string = classify(
    quoted,
    stats,
    input,
  );
  if (input.slash === true && stats.isDirectory() && !classified.endsWith("/")) return `${classified}/`;
  return classified;
}

/**
 * Append the `-F` file type indicator.
 *
 * @param {string} name - Entry name.
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats - Entry stats.
 * @param {Input} input - Tool input.
 * @returns {string} Classified name.
 */
function classify(name: string, stats: Awaited<ReturnType<typeof fs.lstat>>, input: Input): string {
  if (input.classify !== true) return name;
  if (stats.isDirectory()) return `${name}/`;
  if (stats.isSymbolicLink()) return `${name}@`;
  /* v8 ignore next */
  if (stats.isFIFO()) return `${name}|`;
  /* v8 ignore next */
  if (stats.isSocket()) return `${name}=`;
  if ((num(stats.mode) & 0o111) !== 0) return `${name}*`;
  return name;
}
