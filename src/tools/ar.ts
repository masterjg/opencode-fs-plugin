import { Type, type Static } from "@sinclair/typebox";
import { archiveModeField } from "../core/schema-fields.js";
import {
  archivePathField,
  archiveListField,
  archiveTextField,
  extractionRoot,
  planArchiveTarget,
  readArchiveFile,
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
  resolveOutputTarget,
  throwIfAborted,
} from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema = Type.Object(
  {
    mode: archiveModeField("Operation."),
    archive: archivePathField("Archive path."),
    paths: archiveListField("Files to archive (create)."),
    directory: archiveTextField("Extraction directory. Default: current."),
    members: archiveListField("Only these members."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type Member = ArchiveMember;

interface PlannedMember {
  readonly member: Member;
  readonly target: ResolvedTarget;
  readonly kind: "file";
}

interface DecodedMember {
  readonly member: Member | undefined;
  readonly next: number;
}

interface MemberSpan {
  readonly dataStart: number;
  readonly size: number;
}

const MAGIC: string = "!<arch>\n";

export const arTool: ToolSpec<Input> = {
  name: "ar",
  description:
    "Create, list, or extract Unix `ar` archives (GNU short names, mode and mtime preserved on create).",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { directory?: string; paths?: string[]; members?: string[]; archive: string; mode: "list" | "create" | "extract"; }) : Promise<ToolResult> {
    const archive: ResolvedTarget = input.mode === "create"
      ? await resolveOutputTarget(ctx.sandbox, input.archive)
      : await ctx.sandbox.resolveFollow(input.archive);
    await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);

    if (input.mode === "create") {
      const members: Member[] = await createMembers(ctx, input.paths);
      throwIfAborted(ctx.signal);
      await writeArchiveOutput(ctx, archive.full, encode(members));
      return textResult("", { archive: input.archive, members: members.map((member: Member) : string => member.name) });
    }

    const all: Member[] = decode(await readArchiveFile(archive.full));
    const selected: Member[] = selectNamed(all, input.members);

    if (input.mode === "list") {
      return textResult(`${selected.map((member: Member) : string => member.name).join("\n")}\n`, { members: selected.length });
    }

    await extractMembers(
      ctx,
      selected,
      input.directory,
    );
    return textResult("", { extracted: selected.length });
  },
};

/**
 * @param ctx -
 * @param paths -
 * @returns
 */
async function createMembers(
  ctx: RunContext,
  paths: (readonly string[]) | undefined,
): Promise<Member[]> {
  if (paths === undefined || paths.length === 0) {
    throw new FsError("create requires paths.", "invalid");
  }
  const members: Member[] = [];
  for (const requested of paths) {
    throwIfAborted(ctx.signal);
    members.push(await memberFor(ctx, requested));
  }
  return members;
}

/**
 * @param ctx -
 * @param requested -
 * @returns
 */
async function memberFor(ctx: RunContext, requested: string): Promise<Member> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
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
}

/**
 * @param ctx -
 * @param members -
 * @param directory -
 * @returns
 */
async function extractMembers(
  ctx: RunContext,
  members: readonly Member[],
  directory: string | undefined,
): Promise<void> {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    sources: members,
    root,
    plan: (member: Member) : Promise<PlannedMember> => planMember(ctx, member, root),
    write: (item: PlannedMember) : Promise<void> => writeMember(ctx, item),
    nameOf: (item: PlannedMember) : string => item.member.name,
    modeOf: (item: PlannedMember) : number => item.member.mode,
  });
}

/**
 * @param ctx -
 * @param member -
 * @param root -
 * @returns
 */
async function planMember(ctx: RunContext, member: Member, root: ResolvedTarget): Promise<PlannedMember> {
  return {
    member,
    target: await planArchiveTarget(ctx, root.full, safeMemberName(member.name), "file"),
    kind: "file",
  };
}

/**
 * @param ctx -
 * @param item -
 * @returns
 */
async function writeMember(ctx: RunContext, item: PlannedMember): Promise<void> {
  await writeArchiveFile(ctx, item.target.full, item.member.data, item.member.mode);
}

/**
 * @param members -
 * @returns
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
 * @param data -
 * @returns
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
 * @param data -
 * @param offset -
 * @returns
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
 * @param header -
 * @param name -
 * @param data -
 * @param span -
 * @returns
 */
function memberFrom(header: string, name: string, data: Buffer, span: MemberSpan): Member {
  const mtime: number = decimalField(header.slice(16, 28), "mtime", true);
  const uid: number = decimalField(header.slice(28, 34), "uid", true);
  const gid: number = decimalField(header.slice(34, 40), "gid", true);
  return {
    name,
    mode: octalField(header.slice(40, 48)),
    uid,
    gid,
    mtime,
    data: data.subarray(span.dataStart, span.dataStart + span.size),
  };
}

/**
 * @param field -
 * @param label -
 * @param blankDefault -
 * @returns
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
 * @param field -
 * @returns
 */
function octalField(field: string): number {
  const text: string = field.trim();
  if (text === "") return 0o644;
  if (!/^[0-7]+$/.test(text)) throw new FsError("Invalid ar mode field.", "archive");
  return Number.parseInt(text, 8);
}
