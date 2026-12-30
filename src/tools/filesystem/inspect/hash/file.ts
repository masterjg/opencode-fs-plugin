import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { Algorithm as HashAlgorithm } from '@/tools/filesystem/inspect/hash/algorithm.js';
import type { Stream as HashStream } from '@/tools/filesystem/inspect/hash/stream.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Streams one resolved file through a digest implementation.
 */
export class File {
  private readonly hasher: Ro<HashStream>;

  private readonly reader: BufferedStreamReader;

  /**
   * Creates a file hasher over shared stream and digest services.
   *
   * @param reader The reader input.
   * @param hasher The hasher input.
   */
  public constructor(reader: BufferedStreamReader, hasher: Ro<HashStream>) {
    this.hasher = hasher;
    this.reader = reader;
  }

  /**
   * Hashes the file at the supplied absolute path.
   *
   * @param algorithm The algorithm input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async digest(algorithm: HashAlgorithm, full: string): Promise<string> {
    return await this.hasher.digest(algorithm, this.reader.readFiles([full]));
  }
}
