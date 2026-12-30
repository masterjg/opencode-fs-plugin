import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Checksum as CurlChecksum } from '@/tools/system/curl/checksum/checksum.js';
import { BodyHasher as CurlChecksumBodyHasher } from '@/tools/system/curl/checksum/body-hasher.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Accumulates response body bytes alongside the incremental checksum hasher.
 */
export class Accumulator {
  public readonly digester: CurlChecksumBodyHasher;

  private totalBytes: number = CollectionSizes.empty;

  /**
   * Creates the accumulator instance.
   *
   * @param checksum The checksum input.
   */
  public constructor(checksum: Ro<CurlChecksum | undefined>) {
    this.digester = new CurlChecksumBodyHasher(checksum);
  }

  /**
   * Adds one response chunk length to the running byte count.
   *
   * @param count The count input.
   */
  public add(count: number): void {
    this.totalBytes += count;
  }

  /**
   * Returns the total response bytes accumulated so far.
   *
   * @returns The resulting value.
   */
  public bytes(): number {
    return this.totalBytes;
  }
}
