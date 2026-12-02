import { Type, type Static } from "@sinclair/typebox";
import { archiveModeField } from "../core/schema-fields.js";
import {
  archiveKindFromMode,
  archiveListField,
  archiveName,
  archivePathField,
  closedObject,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  readArchiveFile,
  requireToolInput,
  resolveArchiveInput,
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
  throwIfAborted,
} from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { decode, encode, type Entry } from "./cpio-format.js";

export { hexField } from "./cpio-format.js";

const Schema = closedObject({
  paths: archiveListField("Members to create."),
  verbose: Type.Optional(Type.Boolean({ description: "List processed members (`-v`)." })),
  archive: archivePathField("Archive path (`-F`)."),
  member: Type.Optional(Type.String({ description: "Archive member name for stream input." })),
  mode: archiveModeField("Operation (`-o`, `-t`, `-i`)."),
  directory: Type.Optional(Type.String({ description: "Base directory for member names or extraction." })),
  members: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Only these members." })),
  input: Type.Optional(Type.String({ description: "Text data to archive when paths are omitted." })),
});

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

/**
 * Executes one cpio request.
 * Resolves the archive and dispatches the requested operation.
 *
 * @param ctx - Run context.
 * @param input - Validated cpio input.
 * @param io - Tool IO for stdin create.
 * @returns The tool result.
 * @remarks Stdin is read only for create requests without paths.
 */
async function runCpio(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
  const writing: boolean = input.mode === "create";
  const archive: ResolvedTarget = await resolveArchiveInput(ctx, input.mode, input.archive);
  await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);

  if (writing) {
    const entries: Entry[] = await collectEntries(ctx, input, io);
    throwIfAborted(ctx.signal);
    await writeArchiveOutput(ctx, archive.full, encode(entries));
    return textResult(input.verbose === true ? `${entries.map((entry: Entry) : string => entry.name).join("\n")}\n` : "", {
      archive: input.archive,
      members: entries.length,
    });
  }

  const entries: Entry[] = decode(await readArchiveFile(archive.full));
  throwIfAborted(ctx.signal);
  const selected: Entry[] = selectNamed(entries, input.members);

  if (input.mode === "list") {
    const listing: string = selected.map((entry: Entry) : string => entry.name).join("\n");
    return textResult(`${listing}\n`, { members: selected.length });
  }

  await extractEntries(ctx, selected, input.directory);
  const summary: { extracted: number } = { extracted: selected.length };
  return textResult(input.verbose === true ? `${selected.map((entry: Entry) : string => entry.name).join("\n")}\n` : "", summary);
}

export const cpioTool: ToolSpec<Input> = {
  mutates: true,
  description:
    "Create, list, or extract newc cpio archives (`-o`, `-t`, `-i`); supports stdin create and traversal-safe extraction.",
  name: "cpio",
  schema: Schema,
  pipeable: "sink",
  run: runCpio,
};

/**
 * Collects stream input or filesystem members for a new archive.
 * Directory sources contribute their descendants as well.
 *
 * @param ctx - Run context.
 * @param input - Validated cpio input.
 * @param io - Tool IO for stdin create.
 * @returns Encoded member records in request order.
 * @remarks Paths are walked in request order.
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
 * Builds the member record for inline text or piped stdin.
 * Inline text wins over stdin when both are present.
 *
 * @param input - Validated cpio input.
 * @param io - Tool IO carrying optional stdin.
 * @returns The stdin member.
 * @remarks The default member name is `stdin`.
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

/** Resolves the directory that anchors created member names.
 *
 * @param ctx - Run context.
 * @param directory - Requested base directory, or undefined for the sandbox root.
 * @returns The base path.
 */
const sourceBase = async (ctx: RunContext, directory: string | undefined): Promise<string> =>
  directory === undefined
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;

/**
 * Resolves and reads one requested source path.
 * The returned record also reports whether the source is a directory.
 *
 * @param ctx - Run context.
 * @param requested - Source path.
 * @param base - Base used for the archive member name.
 * @returns The member and whether it is a directory.
 * @remarks Permission is asserted before the file is read.
 */
async function collectEntry(ctx: RunContext, requested: string, base: string): Promise<CollectedEntry> {
  throwIfAborted(ctx.signal);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  await ctx.permission.assert([{
    target,
    boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? "directory" : "file"),
  }]);
  const sandboxRoot: string = ctx.sandbox.root;
  const name: string = archiveSourceName(
    requested,
    target.full,
    base,
    sandboxRoot,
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

/** Reads every descendant of a directory as an archive member.
 *
 * @param ctx - Run context.
 * @param target - Directory target.
 * @param name - Archive member name of the directory.
 * @returns Descendant records in walk order.
 */
const directoryChildren = async (ctx: RunContext, target: ResolvedTarget, name: string): Promise<Entry[]> => {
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
};

/** Extracts selected cpio members under the requested directory.
 *
 * @param ctx - Run context.
 * @param selected - Members to extract.
 * @param directory - Destination directory, or undefined for the current one.
 * @returns Nothing.
 */
const extractEntries = async (ctx: RunContext, selected: readonly Entry[], directory: string | undefined): Promise<void> => {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    sources: selected,
    root,
    write: (item: ExtractPlan) : Promise<void> => writePlanned(ctx, item),
    plan: async (entry: Entry) : Promise<ExtractPlan> => {
      const name: string = safeMemberName(entry.name);
      const kind: "file" | "directory" | "symlink" = archiveKindFromMode(entry.mode);
      return {
        entry,
        name,
        kind,
        target: await planArchiveTarget(ctx, root.full, name, kind, entry.data.toString("utf8")),
      };
    },
    modeOf: (item: ExtractPlan) : number => item.entry.mode,
    nameOf: (item: ExtractPlan) : string => item.name,
  });
};

/** Materializes one planned cpio member.
 *
 * @param ctx - Run context.
 * @param item - Planned member.
 * @returns Nothing.
 */
const writePlanned = async (ctx: RunContext, item: ExtractPlan): Promise<void> => {
  throwIfAborted(ctx.signal);
  await materializeArchiveEntry(ctx, {
    kind: item.kind,
    target: item.target,
    mode: item.entry.mode,
    data: item.entry.data,
    linkname: item.kind === "symlink" ? item.entry.data.toString("utf8") : undefined,
  });
};

/** Reads one filesystem entry into a cpio member record.
 *
 * @param full - Absolute source path.
 * @param name - Archive member name.
 * @param stats - Source lstat result.
 * @returns The member record.
 */
const entryFor = async (
  full: string,
  name: string,
  stats: Awaited<ReturnType<typeof fs.lstat>>,
): Promise<Entry> => {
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
};
