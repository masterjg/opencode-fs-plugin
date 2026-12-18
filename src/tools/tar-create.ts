import type * as tar from "tar-stream";
import { archiveName, writeArchiveOutput } from "../core/archive-util.js";
import { type ArchivePlan, gzipAsync, type Member } from "./tar-common.js";
import type { BigIntStats, Stats } from "node:fs";
import { OCTAL_644, OCTAL_7777 } from "../core/numbers-base.js";
import { bitwiseAnd } from "../core/bitwise.js";
import { collect } from "../core/stream.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import type { RunContext } from "../core/types.js";
import { ZERO } from "../core/numbers.js";

/**
 * Adds the default user, group, and device fields to a tar header.
 *
 * @param fields - Required header fields.
 * @returns The complete tar header.
 */
export const tarHeader = function tarHeader(fields: DeepReadonly<{
  readonly gid: number;
  readonly linkname: string;
  readonly mode: number;
  readonly mtime: Date;
  readonly name: string;
  readonly size: number;
  readonly type: "file" | "directory" | "symlink";
  readonly uid: number;
}>): tar.Header {
  return {
    ...fields,
    devmajor: ZERO,
    devminor: ZERO,
    gname: "",
    uname: "",
  };
};
/**
 * Builds the tar header for a stream-created member.
 *
 * @param name - Archive member name.
 * @param size - Payload size.
 * @returns The tar header.
 */
export const streamHeader = function streamHeader(name: string, size: number): tar.Header {
  return tarHeader({
    gid: ZERO,
    linkname: "",
    mode: OCTAL_644,
    mtime: new Date(),
    name: archiveName(name),
    size,
    type: "file",
    uid: ZERO,
  });
};
/** Collects requested paths and their directory descendants as members.
 *
 * @param ctx - Run context.
 * @param requestedPaths - Requested source paths.
 * @param createBase - Base used for archive member names.
 * @param excludes - Optional exclude matcher.
 * @returns Collected members in walk order.
 */
/** Builds a tar header from one filesystem member.
 *
 * @param member - Source member.
 * @returns The tar header.
 */
const memberKind = function memberKind(stats: DeepReadonly<Stats | BigIntStats>): "file" | "directory" | "symlink" {
  if (stats.isDirectory()) {return "directory";}
  if (stats.isSymbolicLink()) {return "symlink";}
  return "file";
};
/**
 * Builds one tar entry header from file metadata.
 *
 * @param member - Archive member.
 * @returns The tar header.
 */
export const memberHeader = async function memberHeader(member: DeepReadonly<Member>): Promise<tar.Header> {
  return tarHeader({
    gid: Number(member.stats.gid),
    linkname: member.stats.isSymbolicLink() ? await fs.readlink(member.full) : "",
    mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
    mtime: member.stats.mtime,
    name: archiveName(member.name),
    size: member.stats.isFile() ? Number(member.stats.size) : ZERO,
    type: memberKind(member.stats),
    uid: Number(member.stats.uid),
  });
};
/** Appends every collected member to a tar pack.
 *
 * @param pack - Tar pack being written.
 * @param members - Members to append.
 * @returns Member names in append order.
 */
export const appendMembers = async function appendMembers(pack: DeepReadonly<tar.Pack>, members: DeepReadonly<Member[]>): Promise<string[]> {
  const names: string[] = [];
  await eachSequential(members, async (member): Promise<void> => {
    const header: tar.Header = await memberHeader(member);
    if (member.stats.isFile()) {
      pack.entry(header, await fs.readFile(member.full));
    } else {
      pack.entry(header);
    }
    names.push(header.name);
  });
  return names;
};
/**
 * Collects a finalized tar pack and optionally compresses it.
 *
 * @param pack - Finalized tar pack.
 * @param useGzip - Whether to gzip the collected bytes.
 * @returns Archive bytes.
 */
const finalizePack = async function finalizePack(pack: DeepReadonly<tar.Pack>, useGzip: boolean): Promise<Buffer> {
  const buffer: Buffer = await collect(pack);
  return useGzip ? await gzipAsync(buffer) : buffer;
};
/** Finalizes a pack and writes it to the archive target.
 *
 * @param ctx - Run context.
 * @param plan - Resolved archive plan.
 * @param pack - Tar pack being written.
 * @returns Nothing.
 */
export const finalizedArchive = async function finalizedArchive(ctx: DeepReadonly<RunContext>, plan: DeepReadonly<ArchivePlan>, pack: DeepReadonly<tar.Pack>): Promise<void> {
  pack.finalize();
  await writeArchiveOutput(ctx, plan.archive.full, await finalizePack(pack, plan.useGzip));
};
