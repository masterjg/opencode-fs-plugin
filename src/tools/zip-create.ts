import * as path from "node:path";
import { archiveName, assertArchiveSourcePermissions, requireToolInput, safeMemberPath, walkArchiveMembers, writeArchiveOutput } from "../core/archive-util.js";
import type { BigIntStats, Stats } from "node:fs";
import { finishZip, grantZipPath, type Member, type ZipInput } from "./zip-common.js";
import { type IO, type RunContext, textResult, type ToolResult } from "../core/types.js";
import { OCTAL_120777, OCTAL_644, OCTAL_7777 } from "../core/numbers-base.js";
import { ONE, SIX, ZERO } from "../core/numbers.js";
import { bitwiseAnd } from "../core/bitwise.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { FsError } from "../core/errors.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { throwIfAborted } from "../core/safe-output.js";
import { ZipFile as ZipWriter } from "yazl";
/**
 * Creates a one-member ZIP from inline text or piped stdin.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param io - Tool IO carrying stdin.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
export const createFromStream = (async ({
  ctx,
  input,
  io,
  archive,
}: ((DeepReadonly<{
  readonly archive: ResolvedTarget;
  readonly ctx: RunContext;
  readonly input: ZipInput;
  readonly io: IO;
}>))): Promise<ToolResult> => {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? "stdin");
  if (typeof name === "undefined") {throw new FsError("member must not be empty.", "invalid");}
  await grantZipPath(ctx, archive);
  const writer: ZipWriter = new ZipWriter();
  const level: number = input.level ?? SIX;
  writer.addBuffer(
    data,
    archiveName(name),
    {
      compress: level !== ZERO,
      compressionLevel: level,
      mode: OCTAL_644,
      mtime: new Date(),
    },
  );
  await writeArchiveOutput(ctx, archive.full, await finishZip(writer));
  return (textResult("", { archive: input.archive, members: ONE }));
});
/** Collects requested paths and their directory descendants as members.
 *
 * @param ctx - Run context.
 * @param requestedPaths - Requested source paths.
 * @returns Collected members in walk order.
 * @remarks Directory sources are walked with hidden entries included.
 */
const collectRequested = (async function collectRequested(ctx: ((DeepReadonly<RunContext>)), requestedPaths: ((DeepReadonly<string[]>))): Promise<Member[]> {
  throwIfAborted(ctx.signal);
  const members: Member[] = [];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    throwIfAborted(ctx.signal);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const base: string = path.basename(path.resolve(requested));
    const member: Member = { full: target.full, name: base, stats };
    members.push(member);
    if (!stats.isDirectory()) {return;}
    members.push(...await walkArchiveMembers(target.full, base, {
      concurrency: ctx.concurrency,
      signal: ctx.signal,
    }));
  });
  return (members);
});
/**
 * Adds one directory entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - Directory member.
 */
const addDirectory = (function addDirectory(writer: ((DeepReadonly<ZipWriter>)), member: ((DeepReadonly<Member>))): void {
  const name: string = archiveName(member.name);
  writer.addEmptyDirectory(`${name}/`, {
    mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
    mtime: member.stats.mtime,
  });
});
/**
 * Adds one symlink entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - Symlink member.
 * @returns Nothing.
 */
const addSymlink = (async (writer: ((DeepReadonly<ZipWriter>)), member: ((DeepReadonly<Member>))): Promise<void> => {
  const name: string = archiveName(member.name);
  writer.addBuffer(
    Buffer.from(await fs.readlink(member.full)),
    name,
    {
      compress: true,
      mode: OCTAL_120777,
      mtime: member.stats.mtime,
    },
  );
});
/**
 * Adds one regular file entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - File member.
 * @param level - Compression level.
 */
const addFile = (function addFile(writer: ((DeepReadonly<ZipWriter>)), member: ((DeepReadonly<Member>)), level: ((number))): void {
  const name: string = archiveName(member.name);
  writer.addFile(
    member.full,
    name,
    {
      compress: level !== ZERO,
      compressionLevel: level,
      mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
      mtime: member.stats.mtime,
    },
  );
});
/** Adds every collected member to a ZIP writer.
 *
 * @param ctx - Run context.
 * @param writer - ZIP writer.
 * @param members - Members to add.
 * @param level - Compression level.
 * @returns Nothing.
 * @remarks Entries are appended in collection order.
 */
const addMembers = (async (ctx: ((DeepReadonly<RunContext>)), writer: ((DeepReadonly<ZipWriter>)), members: ((DeepReadonly<Member[]>)), level: ((number))): Promise<void> => {
  await eachSequential(members, async (member): Promise<void> => {
    throwIfAborted(ctx.signal);
    if (member.stats.isDirectory()) {
      addDirectory(writer, member);
    } else if (member.stats.isSymbolicLink()) {
      await addSymlink(writer, member);
    } else {
      addFile(
        writer,
        member,
        level,
      );
    }
  });
});
/** Creates a ZIP from the requested filesystem paths.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param requestedPaths - Requested source paths.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
export const createFromPaths = (async (
  ctx: ((DeepReadonly<RunContext>)),
  input: ((DeepReadonly<ZipInput>)),
  requestedPaths: ((DeepReadonly<string[]>)),
  archive: ((DeepReadonly<ResolvedTarget>)),
): Promise<ToolResult> => {
  const members: Member[] = await collectRequested(ctx, requestedPaths);
  await assertArchiveSourcePermissions(ctx, members, archive);
  const writer: ZipWriter = new ZipWriter();
  await addMembers(
    ctx,
    writer,
    members,
    input.level ?? SIX,
  );
  await writeArchiveOutput(ctx, archive.full, await finishZip(writer));
  return (textResult("", { archive: input.archive, members: members.length }));
});
