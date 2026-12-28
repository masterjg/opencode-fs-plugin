import type { Buf } from '@/core/support/readonly/buf.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { OutputWriterFactory } from '@/core/fs/output/output-writer-factory.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '@/core/fs/output/safe-output-writer-factory.js';
import type { SplitChunkWriter } from './split-chunk-writer.js';
import type { SplitWriteRequest } from './split-write-request.js';

const OCTAL_666 = 0o666;

/** Writes split chunks to sandbox-resolved output paths in parallel. */
export class WriteSplitChunks implements SplitChunkWriter {
  private readonly factory: Ro<OutputWriterFactory> = new SafeOutputWriterFactory();

  private readonly mode: number = OCTAL_666;

  private static entries(writer: Ro<OutputWriter>, targets: readonly ResolvedTarget[]): PermissionEntry[] {
    return targets.map((target: ResolvedTarget): PermissionEntry => ({
      boundary: writer.boundary(target.full),
      target,
    }));
  }

  private static requests(chunks: readonly Buf[], targets: readonly ResolvedTarget[]): SplitWriteRequest[] {
    return chunks.map((chunk: Buf, index: number): SplitWriteRequest => {
      const target: ResolvedTarget | undefined = targets[index];
      if (typeof target === 'undefined') {
        throw new FsError('Missing split output target.', 'invalid');
      }
      return { chunk, target };
    });
  }

  private static async resolveTargets(
    ctx: Ro<RunContext>,
    writer: Ro<OutputWriter>,
    names: readonly string[],
  ): Promise<ResolvedTarget[]> {
    return await ctx.tasks.map({
      items: names,
      mapper: async (name: string): Promise<ResolvedTarget> => await writer.resolve(ctx.sandbox, name),
      signal: ctx.signal,
    });
  }

  /** Resolves names, authorizes outputs, and writes every chunk. */
  public async write(
    ctx: Ro<RunContext>,
    chunks: readonly Buf[],
    names: readonly string[],
  ): Promise<void> {
    const writer: OutputWriter = this.factory.create(ctx.runtime);
    const targets: ResolvedTarget[] = await WriteSplitChunks.resolveTargets(
      ctx,
      writer,
      names,
    );
    await ctx.permission.assert(WriteSplitChunks.entries(writer, targets));
    const requests: SplitWriteRequest[] = WriteSplitChunks.requests(chunks, targets);
    await ctx.tasks.map({
      items: requests,
      mapper: async (request: Ro<SplitWriteRequest>): Promise<void> => await this.writeOne(
        ctx,
        writer,
        request,
      ),
      signal: ctx.signal,
    });
  }

  private async writeOne(
    ctx: Ro<RunContext>,
    writer: Ro<OutputWriter>,
    request: Ro<SplitWriteRequest>,
  ): Promise<void> {
    await writer.write(
      request.target.full,
      request.chunk,
      {
        mode: this.mode,
        signal: ctx.signal,
      },
    );
  }
}
