import {
  EIGHT,
  ELEVEN,
  FOUR,
  ONE,
  SIX,
  SIXTEEN,
  TWELVE,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Member } from './archive-security-support-model.js';
import { OCTAL_100644 } from '../../src/core/numbers-base.js';

const cpioFieldCount: number = TWELVE + ONE;

/** Pads a byte count to the next four-byte boundary. */
const pad4 = (value: number): Buffer => {
  const remainder: number = value % FOUR;
  const difference: number = FOUR - remainder;
  return Buffer.alloc(difference % FOUR);
};

/** Builds one newc cpio record. */
const newcRecord = (name: string, fields: readonly number[], data: DeepReadonly<Buffer>): Buffer => {
  const nameBytes: Buffer = Buffer.from(`${name}\0`, 'utf8');
  const header: Buffer = Buffer.from(
    `070701${fields
      .map((value: number): string => value.toString(SIXTEEN).padStart(EIGHT, '0'))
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
  const fields: number[] = Array.from({ length: cpioFieldCount }, (): number => ZERO);
  fields[ZERO] = ino;
  fields[ONE] = mode;
  fields[FOUR] = ONE;
  Object.assign(fields, { [SIX]: size });
  Object.assign(fields, { [ELEVEN]: nameSize });
  return fields;
};

/** Builds a newc cpio entry record. */
export const newcEntry = ({
  data,
  mode = OCTAL_100644,
  name,
}: Readonly<{
  data: DeepReadonly<Buffer>;
  mode?: number;
  name: string;
}>): Buffer => newcRecord(
  name,
  newcFields(
    ONE,
    mode,
    data.length,
    name.length + ONE,
  ),
  data,
);

/** Builds the newc cpio trailer record. */
const newcTrailer = (): Buffer => newcRecord(
  'TRAILER!!!',
  newcFields(
    ZERO,
    ZERO,
    ZERO,
    'TRAILER!!!'.length + ONE,
  ),
  Buffer.alloc(ZERO),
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
