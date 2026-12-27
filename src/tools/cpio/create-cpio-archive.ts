import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CpioArchiveCreating } from './cpio-archive-creating.js';
import type { CpioEncoding } from './cpio-encoding.js';
import type { CpioInput } from './cpio-input.js';
import type { CpioMember } from './cpio-member.js';
import type { CpioSourceCollecting } from './cpio-source-collecting.js';
import { CpioSourceCollector } from './collect-cpio-sources.js';
import type { IO } from '@/core/contracts/io.js';
import { NewcCpioEncoder } from './encode-cpio.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/write-archive-output.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Encodes collected cpio entries and writes the archive output. */
export class CpioArchiveWriter implements CpioArchiveCreating {
  private readonly encoder: Ro<CpioEncoding> = new NewcCpioEncoder();

  private readonly outputs: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  private readonly sources: Ro<CpioSourceCollecting> = new CpioSourceCollector();

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
    const entries: CpioMember[] = await this.sources.collect(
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
    const names: string[] = entries.map((entry: Ro<CpioMember>): string => entry.name);
    return this.results.text(input.verbose ?? false ? `${names.join('\n')}\n` : '', {
      archive: input.archive,
      members: names.length,
    });
  }
}
