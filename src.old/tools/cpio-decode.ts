import type { DecodedMember, Entry } from './cpio-types.js';
import type { EIGHT, SIXTEEN } from '../core/numbers.js';
import type { Buf } from '../core/readonly.js';
import { decodeMember } from './cpio-decode-header.js';

const decodeWithPadding = (data: Buf, legacyNamePadding: boolean): Entry[] => {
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
export const decode = (data: Buf): Entry[] => {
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
