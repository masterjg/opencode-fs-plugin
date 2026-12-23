import type { DecodedMember, Entry } from './cpio-types.js';
import type { EIGHT, SIXTEEN } from '../core/numbers.js';
import { decodeMember } from './cpio-decode-header.js';
import type { DeepReadonly } from '../core/readonly.js';

/**
 * Decodes members with one name-padding convention.
 *
 * @param data - Archive bytes.
 * @param legacyNamePadding - Whether to pad names relative to their own length.
 * @returns Decoded members.
 */
const decodeWithPadding = (data: DeepReadonly<Buffer>, legacyNamePadding: boolean): Entry[] => {
  const entries: Entry[] = [];
  let offset: number = 0;
  let radix: typeof EIGHT | typeof SIXTEEN | undefined;
  for (;;) {
    const decoded: DecodedMember = decodeMember(
      data,
      offset,
      legacyNamePadding,
      radix,
    );
    radix ??= decoded.radix;
    const entry: Entry | undefined = decoded.entry;
    if (typeof entry === 'undefined') {
      return entries;
    }
    entries.push(entry);
    offset = decoded.next;
  }
};

/**
 * Parses a newc archive, retrying the legacy octal field layout when the first
 * pass fails.
 *
 * @param data - Archive bytes.
 * @returns Decoded members.
 */
export const decode = (data: DeepReadonly<Buffer>): Entry[] => {
  let firstError: unknown;
  try {
    return decodeWithPadding(data, false);
  } catch (error: unknown) {
    firstError = error;
  }
  try {
    return decodeWithPadding(data, true);
  } catch {
    throw firstError;
  }
};
