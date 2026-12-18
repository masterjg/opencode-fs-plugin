import type * as yauzl from "yauzl";
import { archiveKindFromMode, archiveResult, extractionRoot, materializeArchiveEntry, planArchiveTarget, runArchiveExtraction, safeMemberPath } from "../core/archive-util.js";
import { type ArchiveTarget, type EntryKind, grantZipPath, type PlannedZipEntry, type UnzipInput } from "./zip-common.js";
import { bitwiseAnd, shiftRight } from "../core/bitwise.js";
import { fromErrno, FsError } from "../core/errors.js";
import { OCTAL_644, OCTAL_755, OCTAL_7777 } from "../core/numbers-base.js";
import { openEntry, openZip, readLinkname, type ZipContents } from "./zip-entry.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { SIXTEEN, ZERO } from "../core/numbers.js";
import { collect } from "../core/stream.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";
import { pathExists } from "../core/fsutil.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { throwIfAborted } from "../core/safe-output.js";

/**
 * Lists ZIP entry names.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @param entries - Parsed ZIP entries.
 * @returns The listing result.
 */
export const listEntries = function listEntries(ctx: DeepReadonly<RunContext>, input: DeepReadonly<UnzipInput>, entries: DeepReadonly<yauzl.Entry[]>): ToolResult {
  const names: string[] = [];
  for (const entry of entries) {
    throwIfAborted(ctx.signal);
    names.push(entry.fileName);
  }
  return archiveResult(input.archive, names, true);
};
/**
 * Maps a ZIP entry to an extraction kind.
 *
 * @param entry - ZIP entry.
 * @returns The entry kind.
 */
export const entryKind = function entryKind(entry: DeepReadonly<yauzl.Entry>): EntryKind {
  const unixMode: number = shiftRight(entry.externalFileAttributes, SIXTEEN);
  if (entry.fileName.endsWith("/")) {return "directory";}
  if (unixMode !== ZERO && archiveKindFromMode(unixMode) === "symlink") {return "symlink";}
  return "file";
};
/**
 * Derives the permission bits for a ZIP entry.
 *
 * @param entry - ZIP entry.
 * @param kind - Entry kind.
 * @returns The entry mode.
 */
export const entryMode = function entryMode(entry: DeepReadonly<yauzl.Entry>, kind: EntryKind): number {
  const unixMode: number = shiftRight(entry.externalFileAttributes, SIXTEEN);
  if (unixMode === ZERO) {return kind === "directory" ? OCTAL_755 : OCTAL_644;}
  return bitwiseAnd(unixMode, OCTAL_7777);
};
/**
 * Applies overwrite policy to one planned destination.
 *
 * @param input - Validated unzip input.
 * @param full - Destination path.
 * @param plannedPaths - Destinations already planned.
 * @returns Whether to skip the entry.
 */
const destinationExists = async function destinationExists(full: string, plannedPaths: DeepReadonly<Set<string>>): Promise<boolean> {
  return plannedPaths.has(full) || await pathExists(full);
};

const skipByPolicy = async function skipByPolicy(input: DeepReadonly<UnzipInput>, full: string, plannedPaths: DeepReadonly<Set<string>>): Promise<boolean> {
  return (input.noOverwrite ?? false) && await destinationExists(full, plannedPaths);
};

const overwriteBlocked = async function overwriteBlocked(input: DeepReadonly<UnzipInput>, full: string): Promise<boolean> {
  return !(input.overwrite ?? false) && await pathExists(full);
};

export const shouldSkip = async function shouldSkip(input: DeepReadonly<UnzipInput>, full: string, plannedPaths: DeepReadonly<Set<string>>): Promise<boolean> {
  if (await skipByPolicy(input, full, plannedPaths)) {return true;}
  if (await overwriteBlocked(input, full)) {
    throw new FsError(`File exists: "${full}"`, "exists");
  }
  return false;
};
/**
 * Resolves destinations and overwrite decisions for every ZIP entry.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @param zip - Parsed ZIP contents.
 * @param root - Extraction root path.
 * @returns Planned entries in archive order.
 */
interface PlanZipContext {
  readonly ctx: DeepReadonly<RunContext>;
  readonly input: DeepReadonly<UnzipInput>;
  readonly plannedPaths: DeepReadonly<Set<string>>;
  readonly root: string;
  readonly zip: DeepReadonly<ZipContents>;
}

const plannedZipEntry = async function plannedZipEntry(plan: DeepReadonly<PlanZipContext>, entry: DeepReadonly<yauzl.Entry>): Promise<PlannedZipEntry | undefined> {
  const { ctx, input, plannedPaths, root, zip } = plan;
  throwIfAborted(ctx.signal);
  const name: string | undefined = safeMemberPath(entry.fileName);
  if (typeof name === "undefined") {return NO_VALUE;}
  const kind: EntryKind = entryKind(entry);
  const mode: number = entryMode(entry, kind);
  const target: ArchiveTarget = await planArchiveTarget(ctx, root, name, kind);
  if (kind !== "directory" && await shouldSkip(input, target.full, plannedPaths)) {return NO_VALUE;}
  const linkname: string | undefined = kind === "symlink" ? await readLinkname(zip.file, entry) : NO_VALUE;
  plannedPaths.add(target.full);
  return { entry, kind, linkname, mode, name, target };
};

export const planEntries = async function planEntries(
  ctx: DeepReadonly<RunContext>,
  zip: DeepReadonly<ZipContents>,
  input: DeepReadonly<UnzipInput>,
  root: string,
): Promise<PlannedZipEntry[]> {
  const planned: PlannedZipEntry[] = [];
  const plannedPaths: Set<string> = new Set<string>();
  const plan: PlanZipContext = { ctx, input, plannedPaths, root, zip };
  await eachSequential(zip.entries, async (entry): Promise<void> => {
    const item: PlannedZipEntry | undefined = await plannedZipEntry(plan, entry);
    if (typeof item !== "undefined") {planned.push(item);}
  });
  return planned;
};
/** Executes one unzip request.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @returns The tool result.
 * @remarks The ZIP file is closed after extraction.
 */
const extractZipEntries = async function extractZipEntries(
  ctx: DeepReadonly<RunContext>,
  zip: DeepReadonly<ZipContents>,
  rootTarget: DeepReadonly<ResolvedTarget>,
  planned: DeepReadonly<PlannedZipEntry[]>,
): Promise<string[]> {
  const root: string = rootTarget.full;
  return await runArchiveExtraction(ctx, {
    modeOf: (item: DeepReadonly<PlannedZipEntry>): number => item.mode,
    nameOf: (item: DeepReadonly<PlannedZipEntry>): string => item.name,
    plan: async (item: DeepReadonly<PlannedZipEntry>): Promise<PlannedZipEntry> => await Promise.resolve(item),
    prepare: async (): Promise<void> => {
      await fs.mkdir(root, { recursive: true });
    },
    root: rootTarget,
    sources: planned,
    write: async (item: DeepReadonly<PlannedZipEntry>): Promise<void> => {
      await materializeArchiveEntry(ctx, {
        data: item.kind === "file" ? await collect(await openEntry(zip.file, item.entry)) : NO_VALUE,
        kind: item.kind,
        linkname: item.linkname,
        mode: item.mode,
        target: item.target,
      });
    },
  });
};

export const runUnzip = async function runUnzip(...[ctx, input]: DeepReadonly<[RunContext, UnzipInput]>): Promise<ToolResult> {
  const archive: ResolvedTarget = await ctx.sandbox.resolveFollow(input.archive);
  await grantZipPath(ctx, archive);
  const buffer: Buffer = await fs.readFile(archive.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const zip: ZipContents = await openZip(buffer);
  const rootTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  if (input.mode === "list") {return listEntries(ctx, input, zip.entries);}
  const planned: PlannedZipEntry[] = await planEntries(ctx, zip, input, rootTarget.full);
  const names: string[] = await extractZipEntries(ctx, zip, rootTarget, planned);
  zip.file.close();
  return archiveResult(input.archive, names);
};
