import * as crypto from 'node:crypto';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { CurlBodyDigester } from './curl-body-digester.js';
import type { CurlBodyDigests } from './curl-body-digests.js';
import type { CurlChecksum } from './curl-checksum.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Incremental SHA-256 plus optional checksum hasher for response bodies. */
export class CurlChecksumBodyHasher implements CurlBodyDigester {
  private readonly checksum: Ro<CurlChecksum | undefined>;

  private readonly other: crypto.Hash | undefined;

  private readonly sha256: crypto.Hash;

  public constructor(checksum: Ro<CurlChecksum | undefined>) {
    this.checksum = checksum;
    this.sha256 = crypto.createHash('sha256');
    this.other = typeof checksum === 'undefined' || checksum.algorithm === 'sha256'
      ? NO_VALUE
      : crypto.createHash(checksum.algorithm);
  }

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

  public update(chunk: Buf): void {
    this.sha256.update(chunk);
    this.other?.update(chunk);
  }
}
