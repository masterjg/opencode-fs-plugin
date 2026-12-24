import * as tar from 'tar-stream';
import type { FormatLabel, Member } from './archive-security-support-model.js';
import { collect } from '../../src/core/stream.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { encodeCpio } from './archive-security-support-encode.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { ZipFile as ZipWriter } from 'yazl';

/** Encodes members into a tar archive. */
const encodeTar = async function encodeTar(members: DeepReadonly<readonly Member[]>): Promise<Buffer> {
  const pack: tar.Pack = tar.pack();
  for (const member of members) {
    const data: Buffer = member.data ?? Buffer.alloc(mv('magic0'));
    if (member.target === NO_VALUE) {
      const type: 'directory' | 'file' = member.directory ?? false ? 'directory' : 'file';
      pack.entry(
        { ...{ mode: member.mode, name: member.name }, ...{ size: data.length, type } },
        data,
      );
    } else {
      pack.entry({ ...{ linkname: member.target, mode: member.mode }, ...{ name: member.name, type: 'symlink' } });
    }
  }
  pack.finalize();
  return await collect(pack);
};

/** Encodes members into a ZIP archive. */
const encodeZip = async function encodeZip(members: DeepReadonly<readonly Member[]>): Promise<Buffer> {
  const writer: ZipWriter = new ZipWriter();
  for (const member of members) {
    if (member.directory ?? false) {
      writer.addEmptyDirectory(member.name, { mode: member.mode });
    } else {
      writer.addBuffer(member.data ?? Buffer.from(member.target ?? ''), member.name, {
        compress: false,
        mode: member.mode,
      });
    }
  }
  writer.end();
  return await collect(writer.outputStream);
};

/** Encodes members in the requested archive format. */
export const encode = async function encode(
  label: FormatLabel,
  members: DeepReadonly<readonly Member[]>,
): Promise<Buffer> {
  if (label === 'tar') {
    return await encodeTar(members);
  }
  if (label === 'zip') {
    return await encodeZip(members);
  }
  return encodeCpio(members);
};

/** Builds a single ustar tar member with a fixed checksum. */
const ustarMember = function ustarMember(name: string, mode: number): Buffer {
  const header: Buffer = Buffer.alloc(mv('magic512'), mv('magic0'));

  /** Writes ASCII text into the header at an offset. */
  const writeAscii = (text: string, offset: number): void => {
    header.set(Buffer.from(text, 'ascii'), offset);
  };
  writeAscii(name, mv('magic0'));
  writeAscii(`${mode.toString(mv('magic8')).padStart(mv('magic7'), '0')}\0`, mv('magic100'));
  const fixed: string = [
    '0000000',
    '0000000',
    '00000000001',
    '00000000000',
  ]
    .map((text: string): string => `${text}\u0000`)
    .join('');
  writeAscii(`${fixed}${' '.repeat(mv('magic8'))}0`, mv('magic108'));
  writeAscii('ustar\u0000', mv('magic257'));
  writeAscii('00', mv('magic263'));
  const sum: number = header.reduce((total: number, byte: number): number => total + byte, mv('magic0'));
  writeAscii(`${sum.toString(mv('magic8')).padStart(mv('magic6'), '0')}\0 `, mv('magic148'));
  return Buffer.concat([
    header,
    Buffer.from('x'),
    Buffer.alloc(mv('magic511'), mv('magic0')),
  ]);
};

/** Builds a tar archive from member modes. */
export const tarModeArchive = function tarModeArchive(modes: readonly number[]): Buffer {
  const members: Buffer[] = modes.map((mode: number, index: number): Buffer => ustarMember(`file${index}`, mode));
  return Buffer.concat([...members, Buffer.alloc(mv('magic1024'), mv('magic0'))]);
};
