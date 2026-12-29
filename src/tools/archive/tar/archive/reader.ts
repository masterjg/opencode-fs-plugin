
import { NodeGzipDecompressor } from '@/core/archive/gzip/node-gzip-decompressor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/core/archive/members/runtime-archive-file-reader.js';

/** Reads tar archives from disk with optional gzip decompression. */
export class TarArchiveReader {
  private readonly files: RuntimeArchiveFileReader = new RuntimeArchiveFileReader();

  private readonly gzip: NodeGzipDecompressor = new NodeGzipDecompressor();

  public async read(
    ctx: Ro<RunContext>,
    full: string,
    useGzip: boolean,
  ): Promise<Buffer> {
    const raw: Buffer = await this.files.read(ctx, full);
    if (useGzip) {
      return await this.gzip.decompress(raw);
    }
    return raw;
  }
}
