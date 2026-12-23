import {
  OCTAL_120777,
  OCTAL_7777,
} from '../core/numbers-base.js';
import { archiveName } from '../core/archive-util.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { Member } from './zip-common.js';
import type { RunContext } from '../core/types.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZERO } from '../core/numbers.js';
import type { ZipFile as ZipWriter } from 'yazl';

/** Adds one directory entry to a ZIP writer. @param writer - ZIP writer. @param member - Directory member. */
const addDirectory = function addDirectory(writer: DeepReadonly<ZipWriter>, member: DeepReadonly<Member>): void {
  const name: string = archiveName(member.name);
  writer.addEmptyDirectory(`${name}/`, {
    mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
    mtime: member.stats.mtime,
  });
};

/**
 * Adds one symlink entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - Symlink member.
 * @returns Nothing.
 */
const addSymlink = async (writer: DeepReadonly<ZipWriter>, member: DeepReadonly<Member>): Promise<void> => {
  const name: string = archiveName(member.name);
  writer.addBuffer(Buffer.from(await fs.readlink(member.full)), name, {
    compress: true,
    mode: OCTAL_120777,
    mtime: member.stats.mtime,
  });
};

/**
 * Adds one regular file entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - File member.
 * @param level - Compression level.
 */
const addFile = function addFile(writer: DeepReadonly<ZipWriter>, member: DeepReadonly<Member>, level: number): void {
  const name: string = archiveName(member.name);
  writer.addFile(member.full, name, {
    compress: level !== ZERO,
    compressionLevel: level,
    mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
    mtime: member.stats.mtime,
  });
};

/**
 * Adds every collected member to a ZIP writer.
 *
 * @param ctx - Run context.
 * @param writer - ZIP writer.
 * @param members - Members to add.
 * @param level - Compression level.
 * @returns Nothing. @remarks Entries are appended in collection order.
 */
export const addMembers = async (
  ctx: DeepReadonly<RunContext>,
  writer: DeepReadonly<ZipWriter>,
  members: DeepReadonly<Member[]>,
  level: number,
): Promise<void> => {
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
};
