import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { TransformInput as GzipTransformInput } from './transform-input.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';
import type { Task as TransformTask } from './transform/task.js';

/** Reads, transforms, writes, and optionally removes one gzip-style task source. */
export class SingleTransformExecutor {
  private readonly fs: FsErrorNormalizingRunner;

  private readonly output: SafeArchiveOutputWriter;

  private readonly zero: number = Digits.zero;

  public constructor(
    output: SafeArchiveOutputWriter = new SafeArchiveOutputWriter(),
    runner: FsErrorNormalizingRunner = new FsErrorNormalizingRunner(),
  ) {
    this.output = output;
    this.fs = runner;
  }

  private static async destinationBlocked(
    ctx: Ro<RunContext>,
    input: Ro<GzipTransformInput>,
    task: Ro<TransformTask>,
  ): Promise<boolean> {
    if (input.force ?? false) {
      return false;
    }
    return await SingleTransformExecutor.pathExists(ctx, task.destination.full);
  }

  private static async pathExists(ctx: Ro<RunContext>, full: string): Promise<boolean> {
    try {
      await ctx.runtime.fs.lstat(full);
      return true;
    } catch {
      return false;
    }
  }

  private static async removeSourceUnlessKept(
    ctx: Ro<RunContext>,
    input: Ro<GzipTransformInput>,
    task: Ro<TransformTask>,
  ): Promise<void> {
    if (input.keep ?? false) {
      return;
    }
    await ctx.runtime.fs.unlink(task.source.full).catch((): undefined => NO_VALUE);
  }

  public readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<GzipTransformInput>,
    mode: Ro<TransformMode>,
    task: Ro<TransformTask>,
  ) => Promise<Buffer> = async (
    ctx,
    input,
    mode,
    task,
  ): Promise<Buffer> => {
    const result: Buffer = await mode.transform(
      await this.readData(ctx, task),
    );
    if (input.stdout ?? false) {
      return result;
    }
    await this.writeResult(
      ctx,
      input,
      task,
      result,
    );
    return Buffer.alloc(this.zero);
  };

  private async readData(ctx: Ro<RunContext>, task: Ro<TransformTask>): Promise<Buffer> {
    return await this.fs.run(
      async (): Promise<Buffer> => await ctx.runtime.fs.readFile(task.source.full),
    );
  }

  private async writeResult(
    ctx: Ro<RunContext>,
    input: Ro<GzipTransformInput>,
    task: Ro<TransformTask>,
    result: Buf,
  ): Promise<void> {
    if (await SingleTransformExecutor.destinationBlocked(
      ctx,
      input,
      task,
    )) {
      throw new FsError(`Output exists: "${task.destination.full}"`, 'exists');
    }
    await this.output.write(
      ctx,
      task.destination.full,
      result,
    );
    await SingleTransformExecutor.removeSourceUnlessKept(
      ctx,
      input,
      task,
    );
  }
}
