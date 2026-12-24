import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Member } from './archive-security-support-model.js';
import { mv } from '../magic-numbers.js';

const cpioFieldCount: number = mv('magic12') + mv('magic1');

/** Pads a byte count to the next four-byte boundary. */
const pad4 = (value: number): Buffer => {
  const remainder: number = value % mv('magic4');
  const difference: number = mv('magic4') - remainder;
  return Buffer.alloc(difference % mv('magic4'));
};

/** Builds one newc cpio record. */
const newcRecord = (name: string, fields: readonly number[], data: DeepReadonly<Buffer>): Buffer => {
  const nameBytes: Buffer = Buffer.from(`${name}\0`, 'utf8');
  const header: Buffer = Buffer.from(
    `070701${fields
      .map((value: number): string => value.toString(mv('magic16')).padStart(mv('magic8'), '0'))
      .join('')}`,
    'ascii',
  );
  return Buffer.concat([
    header,
    nameBytes,
    pad4(header.length + nameBytes.length),
    data,
    pad4(data.length),
  ]);
};

const newcFields = function newcFields(
  ino: number,
  mode: number,
  size: number,
  nameSize: number,
): number[] {
  const fields: number[] = Array.from({ length: cpioFieldCount }, (): number => mv('magic0'));
  fields[mv('magic0')] = ino;
  fields[mv('magic1')] = mode;
  fields[mv('magic4')] = mv('magic1');
  Object.assign(fields, { [mv('magic6')]: size });
  Object.assign(fields, { [mv('magic11')]: nameSize });
  return fields;
};

/** Builds a newc cpio entry record. */
export const newcEntry = ({
  data,
  mode = mv('magic0o100644'),
  name,
}: Readonly<{
  data: DeepReadonly<Buffer>;
  mode?: number;
  name: string;
}>): Buffer => newcRecord(
  name,
  newcFields(
    mv('magic1'),
    mode,
    data.length,
    name.length + mv('magic1'),
  ),
  data,
);

/** Builds the newc cpio trailer record. */
const newcTrailer = (): Buffer => newcRecord(
  'TRAILER!!!',
  newcFields(
    mv('magic0'),
    mv('magic0'),
    mv('magic0'),
    'TRAILER!!!'.length + mv('magic1'),
  ),
  Buffer.alloc(mv('magic0')),
);

/** Encodes members into a newc cpio archive. */
export const encodeCpio = (members: DeepReadonly<readonly Member[]>): Buffer => {
  const records: Buffer[] = members.map((member: DeepReadonly<Member>): Buffer => newcEntry({
    data: member.data ?? Buffer.from(member.target ?? ''),
    mode: member.mode,
    name: member.name,
  }));
  return Buffer.concat([...records, newcTrailer()]);
};
