import type { Checksum as CurlChecksum } from '../checksum/checksum.js';
import { BodyHasher as CurlChecksumBodyHasher } from '../checksum/body-hasher.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Accumulates response body bytes alongside the incremental checksum hasher. */
export class Accumulator {
  public readonly digester: CurlChecksumBodyHasher;

  private totalBytes: number = Digits.zero;

  public constructor(checksum: Ro<CurlChecksum | undefined>) {
    this.digester = new CurlChecksumBodyHasher(checksum);
  }

  /** Adds one response chunk length to the running byte count. */
  public add(count: number): void {
    this.totalBytes += count;
  }

  /** Returns the total response bytes accumulated so far. */
  public bytes(): number {
    return this.totalBytes;
  }
}
