import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorNormalizing } from '@/tools/shared/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/tools/shared/archive/with-fs-errors.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/write-archive-output.js';
import type { TransformInput } from './transform-input.js';
import type { TransformMode } from './transform-mode.js';
import type { TransformTask } from './transform-task.js';
import type { TransformTaskExecuting } from './transform-task-executing.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Reads, transforms, writes, and optionally removes one gzip-style task source. */
export class SingleTransformExecutor implements TransformTaskExecuting {
  private readonly fs: Ro<FsErrorNormalizing>;

  private readonly output: Ro<ArchiveOutputWriting>;

  private readonly zero: number = ZERO;

  public constructor(
    output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter(),
    runner: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner(),
  ) {
    this.output = output;
    this.fs = runner;
  }

  private static async destinationBlocked(
    ctx: Ro<RunContext>,
    input: Ro<TransformInput>,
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
    input: Ro<TransformInput>,
    task: Ro<TransformTask>,
  ): Promise<void> {
    if (input.keep ?? false) {
      return;
    }
    await ctx.runtime.fs.unlink(task.source.full).catch((): undefined => NO_VALUE);
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TransformInput>,
    mode: Ro<TransformMode>,
    task: Ro<TransformTask>,
  ): Promise<Buffer> {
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
  }

  private async readData(ctx: Ro<RunContext>, task: Ro<TransformTask>): Promise<Buffer> {
    return await this.fs.run(
      async (): Promise<Buffer> => await ctx.runtime.fs.readFile(task.source.full),
    );
  }

  private async writeResult(
    ctx: Ro<RunContext>,
    input: Ro<TransformInput>,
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
