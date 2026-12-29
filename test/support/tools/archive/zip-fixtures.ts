import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

const EOCD: Buffer = Buffer.from('504b0506', 'hex');
const LOCAL_FLAG = Digits.six;
const CENTRAL_FLAG = Digits.eight;
const EOCD_CENTRAL_OFFSET = Values.sixteen;

const centralOffset = (buffer: Buf): number => buffer.lastIndexOf(EOCD) + EOCD_CENTRAL_OFFSET;

const encrypt = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[LOCAL_FLAG] = Digits.one;
  copy[buffer.readUInt32LE(centralOffset(buffer)) + CENTRAL_FLAG] = Digits.one;
  return copy;
};

const corruptCentral = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[buffer.readUInt32LE(centralOffset(buffer))] = Digits.zero;
  return copy;
};

/** ZIP fixture byte mutators for encrypted and corrupt archive tests. */
export const zipFixtures = { corruptCentral, encrypt };
