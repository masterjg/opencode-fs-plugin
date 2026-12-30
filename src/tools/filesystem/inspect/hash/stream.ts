import { createHash, type Hash } from 'node:crypto';
import type { Algorithm as HashAlgorithm } from '@/tools/filesystem/inspect/hash/algorithm.js';
import type { Ro } from '@/core/readonly/ro.js';

const DIGEST_ENCODING = 'hex';

/**
 * Computes streaming hexadecimal digests over async byte sources.
 */
export class Stream {
  private readonly encoding: 'hex' = DIGEST_ENCODING;

  /**
   * Hashes every chunk of a stream with the requested algorithm.
   *
   * @param algorithm The algorithm input.
   * @param stream The stream input.
   * @returns The resulting value.
   */
  public async digest(algorithm: HashAlgorithm, stream: Ro<AsyncIterable<Buffer>>): Promise<string> {
    const hash: Hash = createHash(algorithm);
    for await (const chunk of stream) {
      hash.update(chunk);
    }
    return hash.digest(this.encoding);
  }
}
