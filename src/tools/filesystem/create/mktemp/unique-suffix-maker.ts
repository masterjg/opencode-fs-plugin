import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Generates random hexadecimal suffixes for temporary path names. */
export class UniqueSuffixMaker {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public suffix(length: number): string {
    const bytes: Buffer = this.runtime.randomBytes(Math.ceil(length / TWO));
    return bytes.toString('hex').slice(ZERO, length);
  }
}
