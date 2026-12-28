import type { CurlChecksum } from './curl-checksum.js';
import { CurlChecksumBodyHasher } from './curl-checksum-body-hasher.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Accumulates response body bytes alongside the incremental checksum hasher. */
export class CurlBodyAccumulator {
  public readonly digester: CurlChecksumBodyHasher;

  private totalBytes: number = ZERO;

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
