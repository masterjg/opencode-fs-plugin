import type { Buf } from '@/core/support/readonly/buf.js';

/** Extracts printable ASCII strings from binary input. */
export interface StringExtractor {
  readonly extract: (data: Buf, minLength: number) => string;
}
