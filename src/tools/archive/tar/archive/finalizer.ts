import type * as tar from 'tar-stream';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { NodeGzipCompressor } from '@/core/archive/gzip/node-gzip-compressor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';
import type { Plan as TarArchivePlan } from './plan.js';

/** Collects finalized tar pack output, gzips optionally, and writes it to disk. */
export class Finalizer {
  private readonly compressor: NodeGzipCompressor = new NodeGzipCompressor();

  private readonly defaultLevel: number = Digits.six;

  private readonly output: SafeArchiveOutputWriter = new SafeArchiveOutputWriter();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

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
