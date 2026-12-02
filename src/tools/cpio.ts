import { Type, type Static } from "@sinclair/typebox";
import { archiveModeField } from "../core/schema-fields.js";
import {
  archiveKindFromMode,
  archiveListField,
  archiveName,
  archivePathField,
  archiveTextField,
  archiveVerboseField,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  readArchiveFile,
  requireToolInput,
  runArchiveExtraction,
  safeMemberName,
  selectNamed,
  walkArchiveMembers,
  writeArchiveOutput,
  type SourceMember,
} from "../core/archive-util.js";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { num } from "../core/fsutil.js";
import {
  archiveSourceName,
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
} from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { decode, encode, type Entry } from "./cpio-format.js";

export { hexField } from "./cpio-format.js";

const Schema = Type.Object(
  {
    mode: archiveModeField("Operation (`-o`, `-t`, `-i`)."),
    archive: archivePathField("Archive path (`-F`)."),
    paths: archiveListField("Members to create."),
    directory: archiveTextField("Base directory for member names or extraction."),
    members: archiveListField("Only these members."),
    input: archiveTextField("Text data to archive when paths are omitted."),
    member: archiveTextField("Archive member name for stream input."),
    verbose: archiveVerboseField("List processed members (`-v`)."),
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
      await writeArchiveOutput(ctx, archive.full, encode(entries));
      return textResult(input.verbose === true ? `${entries.map((entry: Entry) : string => entry.name).join("\n")}\n` : "", {
        archive: input.archive,
        members: entries.length,
      });
    }

    const entries: Entry[] = decode(await readArchiveFile(archive.full));
    const selected: Entry[] = selectNamed(entries, input.members);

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
 * @param ctx -
 * @param input -
 * @param io -
 * @returns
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
 * @param input -
 * @param io -
 * @returns
 */
async function stdinEntry(input: Input, io: IO): Promise<Entry> {
  const data: Buffer = await requireToolInput(input, io);
  return {
    name: safeMemberName(input.member ?? "stdin"),
    mode: 0o100644,
    uid: 0,
    gid: 0,
    mtime: Math.floor(Date.now() / 1000),
    data,
  };
}

/**
 * @param ctx -
 * @param directory -
 * @returns
 */
async function sourceBase(ctx: RunContext, directory: string | undefined): Promise<string> {
  return directory === undefined
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;
}

/**
 * @param ctx -
 * @param requested -
 * @param base -
 * @returns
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
 * @param ctx -
 * @param target -
 * @param name -
 * @returns
 */
async function directoryChildren(ctx: RunContext, target: ResolvedTarget, name: string): Promise<Entry[]> {
  const children: SourceMember[] = await walkArchiveMembers(target.full, name, {
    concurrency: ctx.concurrency,
    signal: ctx.signal,
  });
  const entries: Entry[] = [];
  for (const child of children) {
    throwIfAborted(ctx.signal);
    entries.push(await entryFor(child.full, child.name, child.stats));
  }
  return entries;
}

/**
 * @param ctx -
 * @param selected -
 * @param directory -
 * @returns
 */
async function extractEntries(ctx: RunContext, selected: readonly Entry[], directory: string | undefined): Promise<void> {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    sources: selected,
    root,
    plan: (entry: Entry) : Promise<ExtractPlan> => planEntry(ctx, entry, root),
    write: (item: ExtractPlan) : Promise<void> => writePlanned(ctx, item),
    nameOf: (item: ExtractPlan) : string => item.name,
    modeOf: (item: ExtractPlan) : number => item.entry.mode,
  });
}

/**
 * @param ctx -
 * @param entry -
 * @param root -
 * @returns
 */
async function planEntry(ctx: RunContext, entry: Entry, root: ResolvedTarget): Promise<ExtractPlan> {
  const name: string = safeMemberName(entry.name);
  const kind: "file" | "directory" | "symlink" = archiveKindFromMode(entry.mode);
  const target: ResolvedTarget = await planArchiveTarget(
    ctx,
    root.full,
    name,
    kind,
    entry.data.toString("utf8"),
  );
  return {
    entry,
    name,
    kind,
    target,
  };
}

/**
 * @param ctx -
 * @param item -
 * @returns
 */
async function writePlanned(ctx: RunContext, item: ExtractPlan): Promise<void> {
  throwIfAborted(ctx.signal);
  await materializeArchiveEntry(ctx, {
    target: item.target,
    kind: item.kind,
    mode: item.entry.mode,
    data: item.entry.data,
    linkname: item.kind === "symlink" ? item.entry.data.toString("utf8") : undefined,
  });
}

/**
 * @param full -
 * @param name -
 * @param stats -
 * @returns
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
    name: archiveName(name),
    mode: Number(stats.mode),
    uid: Number(stats.uid),
    gid: Number(stats.gid),
    mtime: Math.floor(num(stats.mtimeMs) / 1000),
    data,
  };
}
