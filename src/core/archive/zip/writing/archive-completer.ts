import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { CreationInput as ZipCreationInput } from '@/core/archive/zip/writing/creation-input.js';
import type { Writer as ZipWriter } from '@/core/archive/zip/writing/writer.js';
import { WriterFinisher as ZipWriterFinisher } from '@/core/archive/zip/writing/writer-finisher.js';

/**
 * Finishes ZIP output streams, writes them, and builds creation tool results.
 */
export class ArchiveCompleter {
  private readonly finisher: ZipWriterFinisher = new ZipWriterFinisher();

  private readonly output: SafeArchiveOutputWriter = new SafeArchiveOutputWriter();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Handles the complete operation.
   *
   * @param ctx The ctx input.
   * @param writer The writer input.
   * @param archive The archive input.
   * @param input The input argument.
   * @param members The members input.
   * @returns The resulting value.
   */
  public readonly complete: (
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    archive: Ro<ResolvedTarget>,
    input: Ro<ZipCreationInput>,
    members: number,
  ) => Promise<ToolResult> = async (
    ctx,
    writer,
    archive,
    input,
    members,
  ): Promise<ToolResult> => {
    const data: Buffer = await this.finisher.finish(writer);
    await this.output.write(
      ctx,
      archive.full,
      data,
    );
    return this.results.text('', {
      archive: input.archive,
      members,
    });
  };
}
