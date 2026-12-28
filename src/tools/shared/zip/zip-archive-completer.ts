import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/safe-archive-output-writer.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipArchiveCompleting } from './zip-archive-completing.js';
import type { ZipArchiveFinishing } from './zip-archive-finishing.js';
import { ZipWriterFinisher } from './zip-writer-finisher.js';

/** Finishes ZIP output streams, writes them, and builds creation tool results. */
export class ZipArchiveCompleter implements ZipArchiveCompleting {
  private readonly finisher: Ro<ZipArchiveFinishing> = new ZipWriterFinisher();

  private readonly output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  public readonly complete: ZipArchiveCompleting['complete'] = async (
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
