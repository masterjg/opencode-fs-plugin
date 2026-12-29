import type { Buf } from '@/core/support/readonly/buf.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const EOCD: Buffer = Buffer.from('504b0506', 'hex');
const LOCAL_FLAG = SIX;
const CENTRAL_FLAG = EIGHT;
const EOCD_CENTRAL_OFFSET = SIXTEEN;

const centralOffset = (buffer: Buf): number => buffer.lastIndexOf(EOCD) + EOCD_CENTRAL_OFFSET;

const encrypt = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[LOCAL_FLAG] = ONE;
  copy[buffer.readUInt32LE(centralOffset(buffer)) + CENTRAL_FLAG] = ONE;
  return copy;
};

const corruptCentral = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[buffer.readUInt32LE(centralOffset(buffer))] = ZERO;
  return copy;
};

/** ZIP fixture byte mutators for encrypted and corrupt archive tests. */
export const archiveZipFixtures = { corruptCentral, encrypt };
