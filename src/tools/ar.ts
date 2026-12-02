import { Type, type Static } from "@sinclair/typebox";
import { archiveModeField } from "../core/schema-fields.js";
import {
  archivePathField,
  archiveResult,
  archiveTextField,
  closedObject,
  extractionRoot,
  planArchiveTarget,
  readArchiveFile,
  resolveArchiveInput,
  runArchiveExtraction,
  safeMemberName,
  selectNamed,
  writeArchiveFile,
  writeArchiveOutput,
  type ArchiveMember,
} from "../core/archive-util.js";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { num } from "../core/fsutil.js";
import {
  outputBoundary,
  throwIfAborted,
} from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

/** One parsed ar member record. */
type Member = ArchiveMember;

const arCleanup = {
  mode: archiveModeField("Operation."),
  members: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Only these members." })),
};

const arSchema = closedObject({
  ...arCleanup,
  directory: archiveTextField("Extraction directory. Default: current."),
  archive: archivePathField("Archive path."),
  paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to archive (create)." })),
});

interface PlannedMember {
  readonly member: Member;
  readonly target: ResolvedTarget;
  readonly kind: "file";
}

type ArInput = Static<typeof arSchema>;

interface DecodedMember {
  readonly member: Member | undefined;
  readonly next: number;
}

interface MemberSpan {
  readonly dataStart: number;
  readonly size: number;
}

const MAGIC: string = "!<arch>\n";

/**
 * Executes one ar request after resolving the archive path.
 *
 * @param ctx - Run context.
 * @param input - Validated ar input.
 * @param _io - Unused tool IO, present for the shared tool signature.
 * @returns The tool result.
 */
async function runAr(ctx: RunContext, input: ArInput, _io?: IO): Promise<ToolResult> {
  const archive: ResolvedTarget = await resolveArchiveInput(ctx, input.mode, input.archive);
  await grantArTarget(ctx, archive);

  if (input.mode === "create") {
    const members: Member[] = await createMembers(ctx, input.paths);
    throwIfAborted(ctx.signal);
    await writeArchiveOutput(ctx, archive.full, encode(members));
    return archiveResult(input.archive, members.map((member: Member) : string => member.name));
  }

  const stored: Member[] = decode(await readArchiveFile(archive.full));
  const chosen: Member[] = selectNamed(stored, input.members);
  if (input.mode === "list") return listMembers(chosen);

  await extractMembers(ctx, chosen, input.directory);
  return textResult("", { extracted: chosen.length });
}

/**
 * Grants access to the resolved ar archive path.
 *
 * @param ctx - Run context.
 * @param archive - Resolved archive path.
 * @returns Nothing.
 */
async function grantArTarget(ctx: RunContext, archive: ResolvedTarget): Promise<void> {
  const grant = { target: archive, boundary: outputBoundary(archive.full) };
  const grants = [grant];
  await ctx.permission.assert(grants);
}

/**
 * Renders the archive-style member listing.
 *
 * @param members - Selected members.
 * @returns The listing result.
 */
function listMembers(members: readonly Member[]): ToolResult {
  const lines: string[] = members.map((member: Member) : string => `${member.name}\n`);
  return textResult(lines.join(""), { members: lines.length });
}

export const arTool: ToolSpec<ArInput> = Object.freeze({
  schema: arSchema,
  description:
    "Create, list, or extract Unix `ar` archives (GNU short names, mode and mtime preserved on create).",
  run: runAr,
  name: "ar",
  pipeable: false,
  mutates: true,
});

/**
 * Validates and reads every requested member for a new archive.
 *
 * @param ctx - Run context.
 * @param paths - Requested source paths.
 * @returns Members in request order.
 */
async function createMembers(
  ctx: RunContext,
  paths: (readonly string[]) | undefined,
): Promise<Member[]> {
  const requestedPaths: readonly string[] = paths ?? [];
  if (requestedPaths.length === 0) throw new FsError("create requires paths.", "invalid");
  const members: Member[] = [];
  for (const [, requested] of requestedPaths.entries()) {
    throwIfAborted(ctx.signal);
    const member: Member = await memberFor(ctx, requested);
    members.push(member);
  }
  return members;
}

/**
 * Reads one regular file and builds its ar member record.
 *
 * @param ctx - Run context.
 * @param requested - Source path to read.
 * @returns The member record.
 */
const memberFor = async (ctx: RunContext, requested: string): Promise<Member> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  const boundary: string = outputBoundary(target.full);
  await ctx.permission.assert([{ target, boundary }]);
  const stats: Stats | BigIntStats = await ctx.sandbox.stat(target.full, requested);
  if (!stats.isFile()) throw new FsError(`Not a regular file: "${requested}".`, "not-file");
  const name: string = path.basename(requested);
  if (Buffer.byteLength(name) > 16) {
    throw new FsError(`Member name too long for the short ar format: "${name}".`, "invalid");
  }
  return {
    name,
    mode: Number(stats.mode) & 0o7777,
    mtime: Math.floor(num(stats.mtimeMs) / 1000),
    uid: Number(stats.uid),
    gid: Number(stats.gid),
    data: await fs.readFile(target.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    }),
  };
};

/**
 * Extracts selected ar members under the requested directory.
 *
 * @param ctx - Run context.
 * @param members - Members to extract.
 * @param directory - Destination directory, or undefined for the current one.
 * @returns Nothing.
 */
async function extractMembers(
  ctx: RunContext,
  members: readonly Member[],
  directory: string | undefined,
): Promise<void> {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    nameOf: (item: PlannedMember) : string => item.member.name,
    root,
    sources: members,
    write: async (item: PlannedMember) : Promise<void> => {
      await writeArchiveFile(ctx, item.target.full, item.member.data, item.member.mode);
    },
    plan: async (member: Member) : Promise<PlannedMember> => ({
      member,
      target: await planArchiveTarget(ctx, root.full, safeMemberName(member.name), "file"),
      kind: "file",
    }),
  });
}

/**
 * Serializes members into a GNU short-name ar archive.
 *
 * @param members - Members to encode.
 * @returns Archive bytes.
 */
function encode(members: readonly Member[]): Buffer {
  const chunks: Buffer[] = [Buffer.from(MAGIC, "ascii")];
  for (const member of members) {
    const header: string = [
      `${member.name}/`.padEnd(16, " "),
      String(member.mtime).padStart(12, " ").slice(-12),
      String(member.uid).padStart(6, " ").slice(-6),
      String(member.gid).padStart(6, " ").slice(-6),
      member.mode.toString(8).padStart(8, " ").slice(-8),
      String(member.data.length).padStart(10, " ").slice(-10),
      "`\n",
    ].join("");
    chunks.push(Buffer.from(header, "ascii"), member.data);
    if (member.data.length % 2 === 1) chunks.push(Buffer.from("\n", "ascii"));
  }
  return Buffer.concat(chunks);
}

/**
 * Parses an ar archive into member records.
 *
 * @param data - Archive bytes.
 * @returns Decoded members, skipping symbol tables.
 */
function decode(data: Buffer): Member[] {
  if (data.subarray(0, MAGIC.length).toString("ascii") !== MAGIC) {
    throw new FsError("Not an ar archive.", "archive");
  }
  const members: Member[] = [];
  let offset: number = MAGIC.length;
  while (offset + 60 <= data.length) {
    const decoded: DecodedMember = readMember(data, offset);
    if (decoded.member !== undefined) members.push(decoded.member);
    offset = decoded.next;
  }
  return members;
}

/**
 * Reads one 60-byte header and its payload span.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The member and the next header offset.
 */
function readMember(data: Buffer, offset: number): DecodedMember {
  const header: string = data.subarray(offset, offset + 60).toString("ascii");
  if (header.slice(58, 60) !== "`\n") throw new FsError("Corrupt ar header.", "archive");
  const name: string = header.slice(0, 16).trim().replace(/\/$/, "");
  const size: number = decimalField(header.slice(48, 58), "size");
  const dataStart: number = offset + 60;
  const next: number = dataStart + size + (size % 2);
  if (dataStart + size > data.length || next <= offset) {
    throw new FsError("Truncated ar member.", "archive");
  }
  const member: Member | undefined = name === "" || name === "/" || name.startsWith("/")
    ? undefined
    : memberFrom(
      header,
      name,
      data,
      { dataStart, size },
    );
  return { member, next };
}

/**
 * Extracts the metadata fields and payload of one member header.
 *
 * @param header - Raw 60-byte header text.
 * @param name - Trimmed member name.
 * @param data - Archive bytes.
 * @param span - Payload location.
 * @returns The member record.
 */
const memberFrom = (header: string, name: string, data: Buffer, span: MemberSpan): Member => {
  const mtime: number = decimalField(header.slice(16, 28), "mtime", true);
  const uid: number = decimalField(header.slice(28, 34), "uid", true);
  const gid: number = decimalField(header.slice(34, 40), "gid", true);
  return {
    data: data.subarray(span.dataStart, span.dataStart + span.size),
    name,
    mtime,
    mode: octalField(header.slice(40, 48)),
    uid,
    gid,
  };
};

/**
 * Parses a decimal header field, optionally treating a blank as zero.
 *
 * @param field - Raw field text.
 * @param label - Field name used in the error message.
 * @param blankDefault - Whether a blank field means zero.
 * @returns The parsed value.
 */
function decimalField(field: string, label: string, blankDefault?: boolean): number {
  const text: string = field.trim();
  if (text === "") {
    if (blankDefault) return 0;
    throw new FsError(`Invalid ar ${label} field.`, "archive");
  }
  if (!/^\d+$/.test(text)) throw new FsError(`Invalid ar ${label} field.`, "archive");
  return Number(text);
}

/**
 * Parses an octal mode field, defaulting a blank to 0644.
 *
 * @param field - Raw field text.
 * @returns The parsed mode.
 */
function octalField(field: string): number {
  const text: string = field.trim();
  if (text === "") return 0o644;
  if (!/^[0-7]+$/.test(text)) throw new FsError("Invalid ar mode field.", "archive");
  return Number.parseInt(text, 8);
}
