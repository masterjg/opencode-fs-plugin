import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArchiveOutputWriting } from '@/core/archive/archive-output-writing.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CpioArchiveCreating } from './cpio-archive-creating.js';
import type { CpioEncoding } from './cpio-encoding.js';
import type { CpioSourceCollecting } from './cpio-source-collecting.js';
import { CpioSourceCollector } from './cpio-source-collector.js';
import { NewcCpioEncoder } from './newc-cpio-encoder.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SafeArchiveOutputWriter } from '@/core/archive/safe-archive-output-writer.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Encodes collected cpio entries and writes the archive output. */
export class CpioArchiveWriter implements CpioArchiveCreating {
  private readonly encoder: Ro<CpioEncoding> = new NewcCpioEncoder();

  private readonly outputs: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  private readonly sources: Ro<CpioSourceCollecting> = new CpioSourceCollector();

  public readonly create: CpioArchiveCreating['create'] = async (
    ctx,
    input,
    io,
    archive,
  ): Promise<ToolResult> => {
    const entries: ArchiveMember[] = await this.sources.collect(
      ctx,
      input,
      io,
    );
    const encoded: Buffer = this.encoder.encode(entries, ctx.runtime.now());
    await this.outputs.write(
      ctx,
      archive.full,
      encoded,
    );
    const names: string[] = entries.map((entry: Ro<ArchiveMember>): string => entry.name);
    return this.results.text(input.verbose ?? false ? `${names.join('\n')}\n` : '', {
      archive: input.archive,
      members: names.length,
    });
  };
}
