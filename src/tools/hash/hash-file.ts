import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { HashAlgorithm } from './hash-algorithm.js';
import type { HashStream } from './hash-stream.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Streams one resolved file through a digest implementation. */
export class HashFile {
  private readonly hasher: Ro<HashStream>;

  private readonly reader: BufferedStreamReader;

  /** Creates a file hasher over shared stream and digest services. */
  public constructor(reader: BufferedStreamReader, hasher: Ro<HashStream>) {
    this.hasher = hasher;
    this.reader = reader;
  }

  /** Hashes the file at the supplied absolute path. */
  public async digest(algorithm: HashAlgorithm, full: string): Promise<string> {
    return await this.hasher.digest(algorithm, this.reader.readFiles([full]));
  }
}
