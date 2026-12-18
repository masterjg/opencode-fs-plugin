import * as path from "node:path";
import { type ArchiveEntryKind, resolveOutputTarget } from "./safe-output.js";
import { fromErrno, FsError } from "./errors.js";
import type { IO, RunContext } from "./types.js";
import { OCTAL_040000, OCTAL_120000, OCTAL_170000 } from "./numbers-base.js";
import { ONE, ZERO } from "./numbers.js";
import { bitwiseAnd } from "./bitwise.js";
import { collect } from "./stream.js";
import type { DeepReadonly } from "./readonly.js";
import { fs } from "./runtime.js";
import { NO_VALUE } from "./absent.js";
import type { ResolvedTarget } from "./sandbox.js";
import type { TString } from "@sinclair/typebox";
import { typebox } from "./typebox.js";
import type { WalkEntry } from "./fsutil.js";
export {
  boolField as archiveVerboseField,
  closedObject,
  defineTool as defineArchiveTool,
  pathsField as archiveListField,
  textField as archiveTextField,
} from "./text-tool.js";
/** One archive member: name, mode, ownership, mtime, and payload. */
export interface ArchiveMember {
  readonly data: Buffer;
  readonly gid: number;
  readonly mode: number;
  readonly mtime: number;
  readonly name: string;
  readonly uid: number;
}
/** Stats returned for one filesystem source member. */
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
/** A filesystem source selected for archive creation. */
export interface SourceMember {
  full: string;
  name: string;
  stats: FileStats;
}
/** Options for collecting a directory's descendants as source members. */
export interface ArchiveWalkOptions {
  readonly concurrency: number;
  readonly include?: ((entry: DeepReadonly<WalkEntry>, member: string) => boolean) | undefined;
  readonly signal: AbortSignal;
}
/** A fully resolved extraction entry ready to be written. */
export interface MaterializedEntry {
  readonly data?: Buffer | undefined;
  readonly kind: ArchiveEntryKind;
  readonly linkname?: string | undefined;
  readonly mode: number;
  readonly target: ResolvedTarget;
}
/**
 * Builds the required archive path field.
 *
 * @param description - Field description.
 * @returns A non-empty string schema.
 */
export const archivePathField = function archivePathField(description: string): TString {
  return typebox.string({
    description,
    minLength: ONE,
  });
};
/**
 * Maps an OS failure from one awaited filesystem operation to a stable code.
 *
 * @param operation - Filesystem operation to run.
 * @returns The operation result.
 */
export const withFsErrors = async <T>(operation: () => Promise<T>): Promise<T> =>
  await operation().catch((error: unknown): never => {
    throw fromErrno(error);
  });
/**
 * Reads an archive file and maps an OS failure to a stable code.
 *
 * @param full - Archive path.
 * @returns Archive bytes.
 */
export const readArchiveFile = async function readArchiveFile(full: string): Promise<Buffer> {
  return await withFsErrors(async () : Promise<Buffer> => await fs.readFile(full));
};
/**
 * Filters named archive entries by an optional member list.
 *
 * @param all - All parsed entries.
 * @param members - Requested names, or undefined for all.
 * @returns Selected entries in their original order.
 */
export const selectNamed = function selectNamed<T extends { readonly name: string }>(
  all: readonly T[],
  members: readonly string[] | undefined,
): T[] {
  if (typeof members === "undefined") {return [...all];}
  const wanted: Set<string> = new Set<string>(members);
  return all.filter((entry: T) : boolean => wanted.has(entry.name));
};
/**
 * Normalizes an archive member name for ar/cpio extraction.
 *
 * @param name - Raw member name.
 * @returns A safe relative path.
 */
export const safeMemberName = function safeMemberName(name: string): string {
  const normalized: string = name.replaceAll("\\", "/").replace(/^\/+/u, "");
  const parts: string[] = normalized.split("/").filter((part: string) : boolean => part !== "" && part !== ".");
  if (parts.length === ZERO || parts.includes("..")) {
    throw new FsError(`Unsafe archive member: "${name}".`, "archive");
  }
  return parts.join("/");
};
/**
 * Normalizes a tar/zip member name, optionally stripping leading components.
 *
 * @param name - Raw member name.
 * @param strip - Leading components to drop.
 * @returns A safe relative path, or undefined when nothing remains.
 */
export const safeMemberPath = function safeMemberPath(name: string, strip: number = ZERO): string | undefined {
  if (name.includes("\0") || path.isAbsolute(name)) {throw new FsError(`Blocked archive path: ${name}`, "archive");}
  const parts: string[] = name.split("/").filter((part: string) : boolean => part.length > ZERO);
  if (parts.includes("..")) {throw new FsError(`Blocked archive path: ${name}`, "archive");}
  const stripped: string[] = parts.slice(strip);
  return stripped.length === ZERO ? NO_VALUE : stripped.join(path.sep);
};
/**
 * Formats an archive member name with forward slashes.
 *
 * @param name - Platform path.
 * @returns The archive member name.
 */
export const archiveName = function archiveName(name: string): string {
  return name.replaceAll(path.sep, "/");
};
/**
 * Derives an extraction entry kind from Unix mode bits.
 *
 * @param mode - Unix mode.
 * @returns The entry kind.
 */
export const archiveKindFromMode = function archiveKindFromMode(mode: number): ArchiveEntryKind {
  if (bitwiseAnd(mode, OCTAL_170000) === OCTAL_040000) {return "directory";}
  if (bitwiseAnd(mode, OCTAL_170000) === OCTAL_120000) {return "symlink";}
  return "file";
};
/**
 * Reads stream input for archive creation, requiring data from somewhere.
 *
 * @param input - Tool input carrying the optional inline text.
 * @param io - Tool IO.
 * @returns Input bytes.
 */
export const requireToolInput = async function requireToolInput(input: { readonly input?: unknown }, io: DeepReadonly<IO>): Promise<Buffer> {
  if (typeof input.input === "undefined" && typeof io.stdin === "undefined") {
    throw new FsError("create requires paths, input, or stdin.", "invalid");
  }
  if (typeof io.stdin === "undefined") {
    if (typeof input.input !== "string") {
      throw new FsError("input must be a string.", "invalid");
    }
    return Buffer.from(input.input, "utf8");
  }
  return await collect(io.stdin);
};
/**
 * Resolves an archive path as a new output or as an existing input.
 *
 * @param ctx - Run context.
 * @param mode - Requested archive operation.
 * @param archive - Archive path from the tool input.
 * @returns The resolved archive target.
 */
export const resolveArchiveInput = async function resolveArchiveInput(
  ctx: DeepReadonly<RunContext>,
  mode: "create" | "list" | "extract",
  archive: string,
): Promise<ResolvedTarget> {
  return mode === "create"
    ? await resolveOutputTarget(ctx.sandbox, archive)
    : await ctx.sandbox.resolveFollow(archive);
};
/**
 * Resolves the directory archive extraction writes into.
 *
 * @param ctx - Run context.
 * @param directory - Requested directory, or undefined for the current one.
 * @returns The resolved extraction root.
 */
export const extractionRoot = async function extractionRoot(ctx: DeepReadonly<RunContext>, directory: string = "."): Promise<ResolvedTarget> {
  return await resolveOutputTarget(ctx.sandbox, directory);
};
