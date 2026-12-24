import * as tar from 'tar-stream';
import {
  EIGHT,
  HUNDRED,
  KIBIBYTE,
  NUMBER_257,
  NUMBER_512,
  SEVEN,
  SIX,
  ZERO,
} from '../../src/core/numbers.js';
import type { FormatLabel, Member } from './archive-security-support-model.js';
import {
  NUMBER_108,
  NUMBER_148,
  NUMBER_263,
} from '../numbers.js';
import { collect } from '../../src/core/stream.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { encodeCpio } from './archive-security-support-encode.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { OCTAL_777 } from '../../src/core/numbers-base.js';
import { ZipFile as ZipWriter } from 'yazl';

/** Encodes members into a tar archive. */
const encodeTar = async function encodeTar(members: DeepReadonly<readonly Member[]>): Promise<Buffer> {
  const pack: tar.Pack = tar.pack();
  for (const member of members) {
    const data: Buffer = member.data ?? Buffer.alloc(ZERO);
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
  const header: Buffer = Buffer.alloc(NUMBER_512, ZERO);

  /** Writes ASCII text into the header at an offset. */
  const writeAscii = (text: string, offset: number): void => {
    header.set(Buffer.from(text, 'ascii'), offset);
  };
  writeAscii(name, ZERO);
  writeAscii(`${mode.toString(EIGHT).padStart(SEVEN, '0')}\0`, HUNDRED);
  const fixed: string = [
    '0000000',
    '0000000',
    '00000000001',
    '00000000000',
  ]
    .map((text: string): string => `${text}\u0000`)
    .join('');
  writeAscii(`${fixed}${' '.repeat(EIGHT)}0`, NUMBER_108);
  writeAscii('ustar\u0000', NUMBER_257);
  writeAscii('00', NUMBER_263);
  const sum: number = header.reduce((total: number, byte: number): number => total + byte, ZERO);
  writeAscii(`${sum.toString(EIGHT).padStart(SIX, '0')}\0 `, NUMBER_148);
  return Buffer.concat([
    header,
    Buffer.from('x'),
    Buffer.alloc(OCTAL_777, ZERO),
  ]);
};

/** Builds a tar archive from member modes. */
export const tarModeArchive = function tarModeArchive(modes: readonly number[]): Buffer {
  const members: Buffer[] = modes.map((mode: number, index: number): Buffer => ustarMember(`file${index}`, mode));
  return Buffer.concat([...members, Buffer.alloc(KIBIBYTE, ZERO)]);
};
