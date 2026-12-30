import type { Buf } from '@/core/readonly/buf.js';

const CENTRAL_FLAG = 8;

const CLEARED_FLAG_BYTE = 0;

const ENCRYPTED_FLAG_BYTE = 1;

const EOCD: Buffer = Buffer.from('504b0506', 'hex');

const EOCD_CENTRAL_OFFSET = 16;

const LOCAL_FLAG = 6;

/**
 * Handles the central offset operation.
 *
 * @param buffer The buffer input.
 * @returns The resulting value.
 */
const centralOffset = (buffer: Buf): number => buffer.lastIndexOf(EOCD) + EOCD_CENTRAL_OFFSET;

/**
 * Handles the encrypt operation.
 *
 * @param buffer The buffer input.
 * @returns The resulting value.
 */
const encrypt = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[LOCAL_FLAG] = ENCRYPTED_FLAG_BYTE;
  copy[buffer.readUInt32LE(centralOffset(buffer)) + CENTRAL_FLAG] = ENCRYPTED_FLAG_BYTE;
  return copy;
};

/**
 * Handles the corrupt central operation.
 *
 * @param buffer The buffer input.
 * @returns The resulting value.
 */
const corruptCentral = (buffer: Buf): Buffer => {
  const copy: Buffer = Buffer.from(Uint8Array.from(buffer));
  copy[buffer.readUInt32LE(centralOffset(buffer))] = CLEARED_FLAG_BYTE;
  return copy;
};

/**
 * ZIP fixture byte mutators for encrypted and corrupt archive tests.
 */
export const zipFixtures = { corruptCentral, encrypt };
