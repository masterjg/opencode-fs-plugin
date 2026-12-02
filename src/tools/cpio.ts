import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import {
  archiveSourceName,
  assertArchivePlan,
  assertArchiveSymlinkPlan,
  assertSafeLinkTarget,
  chmodDirectoryNoFollow,
  finalDirectoryPlans,
  outputBoundary,
  resolveArchiveTarget,
  resolveOutputTarget,
  safeDirectoryMode,
  safeMode,
  throwIfAborted,
  writeOutput,
} from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";
import { decode, encode, type Entry } from "./cpio-format.js";

export { hexField } from "./cpio-format.js";

const Schema: TObject<{ mode: TUnion<[
  TLiteral<"create">,
  TLiteral<"list">,
  TLiteral<"extract">,
]>; archive: TString; paths: TOptional<TArray<TString>>; directory: TOptional<TString>; members: TOptional<TArray<TString>>; input: TOptional<TString>; member: TOptional<TString>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    mode: Type.Union([
      Type.Literal("create"),
      Type.Literal("list"),
      Type.Literal("extract"),
    ], {
      description: "Operation (`-o`, `-t`, `-i`).",
    }),
    archive: Type.String({ minLength: 1, description: "Archive path (`-F`)." }),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Members to create." })),
    directory: Type.Optional(Type.String({ description: "Base directory for member names or extraction." })),
    members: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Only these members." })),
    input: Type.Optional(Type.String({ description: "Text data to archive when paths are omitted." })),
    member: Type.Optional(Type.String({ description: "Archive member name for stream input." })),
    verbose: Type.Optional(Type.Boolean({ description: "List processed members (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface ExtractPlan {
  readonly entry: Entry;
  readonly name: string;
  readonly kind: "file" | "directory" | "symlink";
  readonly target: ResolvedTarget;
}

interface CollectedEntry {
  readonly entry: Entry;
  readonly target: ResolvedTarget;
  readonly directory: boolean;
}

export const cpioTool: ToolSpec<Input> = {
  name: "cpio",
  description:
    "Create, list, or extract newc cpio archives (`-o`, `-t`, `-i`); supports stdin create and traversal-safe extraction.",
  schema: Schema,
  pipeable: "sink",
  mutates: true,
  async run(ctx: RunContext, input: { directory?: string; input?: string; paths?: string[]; members?: string[]; member?: string; verbose?: boolean; archive: string; mode: "list" | "create" | "extract"; }, io: IO) : Promise<ToolResult> {
    const archive: ResolvedTarget = input.mode === "create"
      ? await resolveOutputTarget(ctx.sandbox, input.archive)
      : await ctx.sandbox.resolveFollow(input.archive);
    await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);

    if (input.mode === "create") {
      const entries: Entry[] = await collectEntries(
        ctx,
        input,
        io,
      );
      throwIfAborted(ctx.signal);
      await writeOutput(
        archive.full,
        encode(entries),
        false,
        0o666,
        ctx.signal,
      );
      return textResult(input.verbose === true ? `${entries.map((entry: Entry) : string => entry.name).join("\n")}\n` : "", {
        archive: input.archive,
        members: entries.length,
      });
    }

    const entries: Entry[] = decode(await readArchive(archive.full));
    const selected: Entry[] = selectEntries(entries, input.members);

    if (input.mode === "list") {
      return textResult(`${selected.map((entry: Entry) : string => entry.name).join("\n")}\n`, { members: selected.length });
    }

    await extractEntries(
      ctx,
      selected,
      input.directory,
    );
    return textResult(input.verbose === true ? `${selected.map((entry: Entry) : string => entry.name).join("\n")}\n` : "", {
      extracted: selected.length,
    });
  },
};

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {IO} io
 * @returns {Promise<Entry[]>}
 */
async function collectEntries(ctx: RunContext, input: Input, io: IO): Promise<Entry[]> {
  if (input.paths === undefined || input.paths.length === 0) {
    return [await stdinEntry(input, io)];
  }
  const base: string = await sourceBase(ctx, input.directory);
  const entries: Entry[] = [];
  for (const requested of input.paths) {
    const source: CollectedEntry = await collectEntry(
      ctx,
      requested,
      base,
    );
    entries.push(source.entry);
    if (source.directory) {
      entries.push(...await directoryChildren(
        ctx,
        source.target,
        source.entry.name,
      ));
    }
  }
  return entries;
}

/**
 * @param {Input} input
 * @param {IO} io
 * @returns {Promise<Entry>}
 */
async function stdinEntry(input: Input, io: IO): Promise<Entry> {
  if (input.input === undefined && io.stdin === undefined) {
    throw new FsError("create requires paths, input, or stdin.", "invalid");
  }
  const data: Buffer = io.stdin === undefined
    ? Buffer.from(String(input.input), "utf8")
    : await collect(io.stdin);
  return {
    name: safeName(input.member ?? "stdin"),
    mode: 0o100644,
    uid: 0,
    gid: 0,
    mtime: Math.floor(Date.now() / 1000),
    data,
  };
}

/**
 * @param {RunContext} ctx
 * @param {string | undefined} directory
 * @returns {Promise<string>}
 */
async function sourceBase(ctx: RunContext, directory: string | undefined): Promise<string> {
  return directory === undefined
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {string} base
 * @returns {Promise<CollectedEntry>}
 */
async function collectEntry(ctx: RunContext, requested: string, base: string): Promise<CollectedEntry> {
  throwIfAborted(ctx.signal);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  await ctx.permission.assert([{
    target,
    boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? "directory" : "file"),
  }]);
  const name: string = archiveSourceName(
    requested,
    target.full,
    base,
    ctx.sandbox.root,
  );
  return {
    entry: await entryFor(
      target.full,
      name,
      stats,
    ),
    target,
    directory: stats.isDirectory(),
  };
}

/**
 * @param {RunContext} ctx
 * @param {ResolvedTarget} target
 * @param {string} name
 * @returns {Promise<Entry[]>}
 */
async function directoryChildren(ctx: RunContext, target: ResolvedTarget, name: string): Promise<Entry[]> {
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    recursive: true,
    includeHidden: true,
    concurrency: ctx.concurrency,
    signal: ctx.signal,
  });
  const entries: Entry[] = [];
  for (const child of walkEntries) {
    throwIfAborted(ctx.signal);
    entries.push(await entryFor(
      child.path,
      path.join(name, path.relative(target.full, child.path)),
      child.stats,
    ));
  }
  return entries;
}

/**
 * @param {string} full
 * @returns {Promise<Buffer>}
 */
async function readArchive(full: string): Promise<Buffer> {
  try {
    return await fs.readFile(full);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * @param {readonly Entry[]} entries
 * @param {(readonly string[]) | undefined} members
 * @returns {Entry[]}
 */
function selectEntries(entries: readonly Entry[], members: (readonly string[]) | undefined): Entry[] {
  if (members === undefined) return [...entries];
  const wanted: Set<string> = new Set<string>(members);
  return entries.filter((entry: Entry) : boolean => wanted.has(entry.name));
}

/**
 * @param {RunContext} ctx
 * @param {readonly Entry[]} selected
 * @param {string | undefined} directory
 * @returns {Promise<void>}
 */
async function extractEntries(ctx: RunContext, selected: readonly Entry[], directory: string | undefined): Promise<void> {
  const root: ResolvedTarget = directory === undefined
    ? await resolveOutputTarget(ctx.sandbox, ".")
    : await resolveOutputTarget(ctx.sandbox, directory);
  const plan: ExtractPlan[] = await mapLimit(
    selected,
    ctx.concurrency,
    (entry: Entry) : Promise<ExtractPlan> => planEntry(
      ctx,
      entry,
      root,
    ),
    ctx.signal,
  );
  throwIfAborted(ctx.signal);
  assertArchiveSymlinkPlan(plan);
  await assertArchivePlan(
    ctx.permission,
    plan,
    { target: root, boundary: root.full },
  );
  for (const item of plan) await writePlanned(ctx, item);
  const directories: ExtractPlan[] = finalDirectoryPlans(plan);
  for (const item of directories) await chmodPlanned(ctx, item);
}

/**
 * @param {RunContext} ctx
 * @param {Entry} entry
 * @param {ResolvedTarget} root
 * @returns {Promise<ExtractPlan>}
 */
async function planEntry(ctx: RunContext, entry: Entry, root: ResolvedTarget): Promise<ExtractPlan> {
  throwIfAborted(ctx.signal);
  const name: string = safeName(entry.name);
  const kind: "file" | "directory" | "symlink" = entryKind(entry.mode);
  if (kind === "symlink") assertSafeLinkTarget(entry.data.toString("utf8"));
  const target: ResolvedTarget = await resolveArchiveTarget(
    ctx.sandbox,
    root.full,
    path.join(root.full, name),
    kind,
  );
  return {
    entry,
    name,
    kind,
    target,
  };
}

/**
 * @param {number} mode
 * @returns {"directory" | "file" | "symlink"}
 */
function entryKind(mode: number): "file" | "directory" | "symlink" {
  if ((mode & 0o170000) === 0o040000) return "directory";
  if ((mode & 0o170000) === 0o120000) return "symlink";
  return "file";
}

/**
 * @param {RunContext} ctx
 * @param {ExtractPlan} item
 * @returns {Promise<void>}
 */
async function writePlanned(ctx: RunContext, item: ExtractPlan): Promise<void> {
  throwIfAborted(ctx.signal);
  if (item.kind === "directory") {
    await makeDirectory(item.target.full);
    return;
  }
  if (item.kind === "symlink") {
    await writeSymlink(item.target.full, item.entry.data.toString("utf8"));
    return;
  }
  await writeMember(ctx, item);
}

/**
 * @param {string} full
 * @returns {Promise<void>}
 */
async function makeDirectory(full: string): Promise<void> {
  try {
    await fs.mkdir(full, { recursive: true });
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * @param {string} full
 * @param {string} linkname
 * @returns {Promise<void>}
 */
async function writeSymlink(full: string, linkname: string): Promise<void> {
  try {
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.symlink(linkname, full);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * @param {RunContext} ctx
 * @param {ExtractPlan} item
 * @returns {Promise<void>}
 */
async function writeMember(ctx: RunContext, item: ExtractPlan): Promise<void> {
  try {
    await fs.mkdir(path.dirname(item.target.full), { recursive: true });
  } catch (error: unknown) {
    throw fromErrno(error);
  }
  const mode: number = safeMode(item.entry.mode);
  await writeOutput(
    item.target.full,
    item.entry.data,
    false,
    mode,
    ctx.signal,
    mode,
  );
}

/**
 * @param {RunContext} ctx
 * @param {ExtractPlan} item
 * @returns {Promise<void>}
 */
async function chmodPlanned(ctx: RunContext, item: ExtractPlan): Promise<void> {
  throwIfAborted(ctx.signal);
  await chmodDirectoryNoFollow(
    item.target.full,
    safeDirectoryMode(item.entry.mode),
  );
}

/**
 * @param {string} full
 * @param {string} name
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @returns {Promise<Entry>}
 */
async function entryFor(
  full: string,
  name: string,
  stats: Awaited<ReturnType<typeof fs.lstat>>,
): Promise<Entry> {
  const data: Buffer<ArrayBuffer> = stats.isSymbolicLink()
    ? Buffer.from(await fs.readlink(full), "utf8")
    : stats.isFile()
      ? await fs.readFile(full)
      : Buffer.alloc(0);
  return {
    name: name.split(path.sep).join("/"),
    mode: Number(stats.mode),
    uid: Number(stats.uid),
    gid: Number(stats.gid),
    mtime: Math.floor(num(stats.mtimeMs) / 1000),
    data,
  };
}

/**
 * @param {string} name
 * @returns {string}
 */
function safeName(name: string): string {
  const normalized: string = name.replaceAll("\\", "/").replace(/^\/+/, "");
  const parts: string[] = normalized.split("/").filter((part: string) : boolean => part !== "" && part !== ".");
  if (parts.length === 0 || parts.includes("..")) {
    throw new FsError(`Unsafe archive member: "${name}".`, "archive");
  }
  return parts.join("/");
}
