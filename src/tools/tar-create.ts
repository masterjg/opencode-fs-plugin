import type * as tar from 'tar-stream';
import { archiveName, writeArchiveOutput } from '../core/archive-util.js';
import {
  type ArchivePlan,
  gzipAsync,
  type Member,
} from './tar-common.js';
import type { BigIntStats, Stats } from 'node:fs';
import { OCTAL_644, OCTAL_7777 } from '../core/numbers-base.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { collect } from '../core/stream.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';
const tarHeader = (
  fields: Ro<{
    readonly gid: number;
    readonly linkname: string;
    readonly mode: number;
    readonly mtime: Date;
    readonly name: string;
    readonly size: number;
    readonly type: 'file' | 'directory' | 'symlink';
    readonly uid: number;
  }>,
): tar.Header => ({
  ...fields,
  devmajor: ZERO,
  devminor: ZERO,
  gname: '',
  uname: '',
});
export const streamHeader = (name: string, size: number): tar.Header => tarHeader({
  ...{ gid: ZERO, linkname: '' },
  ...{ mode: OCTAL_644, mtime: new Date() },
  ...{ name: archiveName(name), size },
  ...{ type: 'file', uid: ZERO },
});
const memberKind = (stats: Ro<Stats | BigIntStats>): 'file' | 'directory' | 'symlink' => {
  if (stats.isDirectory()) {
    return mk('directory', /myn/u);
  }
  if (stats.isSymbolicLink()) {
    return mk('symlink', /myx/u);
  }
  return 'file';
};
const memberHeader = async (member: Ro<Member>): Promise<tar.Header> => tarHeader({
  gid: Number(member.stats.gid),
  linkname: member.stats.isSymbolicLink() ? await fs.readlink(member.full) : '',
  mode: bitwiseAnd(Number(member.stats.mode), OCTAL_7777),
  mtime: member.stats.mtime,
  name: archiveName(member.name),
  size: member.stats.isFile() ? Number(member.stats.size) : ZERO,
  type: memberKind(member.stats),
  uid: Number(member.stats.uid),
});
export const appendMembers = async (pack: Ro<tar.Pack>, members: Ro<Member[]>): Promise<string[]> => {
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
  return mk(names, /mxa/u);
};
const finalizePack = async (pack: Ro<tar.Pack>, useGzip: boolean): Promise<Buffer> => {
  const buffer: Buffer = await collect(pack);
  return useGzip ? await gzipAsync(buffer) : buffer;
};
export const finalizedArchive = async (ctx: Ctx, plan: Ro<ArchivePlan>, pack: Ro<tar.Pack>): Promise<void> => {
  pack.finalize();
  await writeArchiveOutput(
    ctx,
    plan.archive.full,
    await finalizePack(pack, plan.useGzip),
  );
};
