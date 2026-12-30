import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as CpioInput } from '@/tools/archive/cpio/input.js';
import { SourceCollector as CpioSourceCollector } from '@/tools/archive/cpio/source-collector.js';
import type { IO } from '@/core/contracts/io.js';
import { CpioEncoder as NewcCpioEncoder } from '@/tools/archive/cpio/newc/cpio-encoder.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Encodes collected cpio entries and writes the archive output.
 */
export class Writer {
  private readonly encoder: NewcCpioEncoder = new NewcCpioEncoder();

  private readonly outputs: SafeArchiveOutputWriter = new SafeArchiveOutputWriter();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly sources: CpioSourceCollector = new CpioSourceCollector();

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @param archive The archive input.
   * @returns The resulting value.
   */
  public async create(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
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
  }
}
