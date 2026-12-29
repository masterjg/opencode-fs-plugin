import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const HEX_DIGITS_PER_BYTE = 2;

/** Generates random hexadecimal suffixes for temporary path names. */
export class UniqueSuffixMaker {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public suffix(length: number): string {
    const bytes: Buffer = this.runtime.randomBytes(Math.ceil(length / HEX_DIGITS_PER_BYTE));
    return bytes.toString('hex').slice(SequenceIndexes.first, length);
  }
}
