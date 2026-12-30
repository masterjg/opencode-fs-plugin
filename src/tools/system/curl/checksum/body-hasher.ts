import * as crypto from 'node:crypto';
import type { Buf } from '@/core/readonly/buf.js';
import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';
import type { Checksum as CurlChecksum } from '@/tools/system/curl/checksum/checksum.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Incremental SHA-256 plus optional checksum hasher for response bodies.
 */
export class BodyHasher {
  private readonly checksum: Ro<CurlChecksum | undefined>;

  private readonly other: crypto.Hash | undefined;

  private readonly sha256: crypto.Hash;

  /**
   * Creates the body hasher instance.
   *
   * @param checksum The checksum input.
   */
  public constructor(checksum: Ro<CurlChecksum | undefined>) {
    this.checksum = checksum;
    this.sha256 = crypto.createHash('sha256');
    this.other = typeof checksum === 'undefined' || checksum.algorithm === 'sha256'
      ? NO_VALUE
      : crypto.createHash(checksum.algorithm);
  }

  /**
   * Handles the digests operation.
   *
   * @returns The resulting value.
   */
  public digests(): CurlBodyDigests {
    const sha256: string = this.sha256.digest('hex');
    if (typeof this.checksum === 'undefined') {
      return { checksum: NO_VALUE, sha256 };
    }
    const actual: string = typeof this.other === 'undefined'
      ? sha256
      : this.other.digest('hex');
    if (actual !== this.checksum.digest) {
      const expected: string = `${this.checksum.algorithm}:${this.checksum.digest}`;
      const actualText: string = `${this.checksum.algorithm}:${actual}`;
      throw new FsError(`Checksum mismatch: expected ${expected}, got ${actualText}.`, 'checksum');
    }
    return { checksum: actual, sha256 };
  }

  /**
   * Updates the configured value.
   *
   * @param chunk The chunk input.
   */
  public update(chunk: Buf): void {
    this.sha256.update(chunk);
    this.other?.update(chunk);
  }
}
