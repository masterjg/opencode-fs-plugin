import type { ArchiveFileReading } from '@/tools/shared/archive/archive-file-reading.js';
import type { GzipDecompressing } from '@/tools/shared/gzip/gzip-decompressing.js';
import { NodeGzipDecompressor } from '@/tools/shared/gzip/node-gzip-decompressor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/tools/shared/archive/runtime-archive-file-reader.js';
import type { TarArchiveReading } from './tar-archive-reading.js';

/** Reads tar archives from disk with optional gzip decompression. */
export class TarArchiveReader implements TarArchiveReading {
  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly gzip: Ro<GzipDecompressing> = new NodeGzipDecompressor();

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
