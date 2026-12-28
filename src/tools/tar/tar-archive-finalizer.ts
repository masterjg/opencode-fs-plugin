import type * as tar from 'tar-stream';
import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { GzipCompressing } from '@/tools/shared/gzip/gzip-compressing.js';
import { NodeGzipCompressor } from '@/tools/shared/gzip/node-gzip-compressor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/safe-archive-output-writer.js';
import { SIX } from '@/core/support/numbers/six.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TarArchiveFinalizing } from './tar-archive-finalizing.js';
import type { TarArchivePlan } from './tar-archive-plan.js';

/** Collects finalized tar pack output, gzips optionally, and writes it to disk. */
export class TarArchiveFinalizer implements TarArchiveFinalizing {
  private readonly compressor: Ro<GzipCompressing> = new NodeGzipCompressor();

  private readonly defaultLevel: number = SIX;

  private readonly output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public async finalize(
    ctx: Ro<RunContext>,
    plan: Ro<TarArchivePlan>,
    pack: Ro<tar.Pack>,
  ): Promise<void> {
    pack.finalize();
    const raw: Buffer = await this.reader.collect(pack);
    const data: Buffer = plan.useGzip
      ? await this.compressor.compress(raw, this.defaultLevel)
      : raw;
    await this.output.write(
      ctx,
      plan.archive.full,
      data,
    );
  }
}
