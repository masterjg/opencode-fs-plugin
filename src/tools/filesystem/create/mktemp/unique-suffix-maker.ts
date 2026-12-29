import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Generates random hexadecimal suffixes for temporary path names. */
export class UniqueSuffixMaker {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public suffix(length: number): string {
    const bytes: Buffer = this.runtime.randomBytes(Math.ceil(length / Digits.two));
    return bytes.toString('hex').slice(Digits.zero, length);
  }
}
