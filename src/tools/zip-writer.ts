import { OCTAL_120777, OCTAL_7777 } from '../core/numbers-base.js';
import { archiveName } from '../core/archive-util.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { Member } from './zip-common.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZERO } from '../core/numbers.js';
import type { ZipFile as ZipWriter } from 'yazl';
const addDirectory = function addDirectory(writer: Ro<ZipWriter>, member: Ro<Member>): void {
  const name: string = archiveName(member.name);
  writer.addEmptyDirectory(`${name}/`, {
    mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
    mtime: member.stats.mtime,
  });
};
const addSymlink = async function addSymlink(
  writer: Extract<Ro<ZipWriter>, unknown>,
  member: Ro<Member>,
): Promise<void> {
  const name: string = archiveName(member.name);
  writer.addBuffer(Buffer.from(await fs.readlink(member.full)), name, {
    ...{ compress: true, mode: OCTAL_120777 },
    ...{ mtime: member.stats.mtime },
  });
};
const addFile = function addFile(writer: Extract<Ro<ZipWriter>, unknown>, member: Ro<Member>, level: number): void {
  const name: string = archiveName(member.name);
  writer.addFile(member.full, name, {
    ...{ compress: level !== ZERO, compressionLevel: level },
    ...{ mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777), mtime: member.stats.mtime },
  });
};
export const addMembers = async function addMembers(
  ctx: Ctx,
  writer: Extract<Exclude<Extract<Ro<ZipWriter>, unknown>, never>, unknown>,
  members: Ro<Member[]>,
  level: number,
): Promise<void> {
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
