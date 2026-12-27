import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FileTargetCreator } from '@/core/fs/paths/file-target-creator.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/not-found-tolerant-stats-reader.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileTargetCreator } from '@/core/fs/paths/runtime-file-target-creator.js';
import type { Stats } from 'node:fs';
import type { TouchFileApplier } from './touch-file-applier.js';
import type { TouchInput } from './touch-input.js';
import type { TouchTimes } from './touch-times.js';

/** Runtime-backed touch path preparation and timestamp application. */
export class TouchOperator implements TouchFileApplier {
  private readonly creator: Ro<FileTargetCreator>;

  private readonly errors: Ro<ErrorNormalizer>;

  private readonly optional: Ro<NotFoundTolerantStatsReader>;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.errors = errors;
    this.runtime = runtime;
    this.optional = new NotFoundTolerantStatsReader();
    this.creator = new RuntimeFileTargetCreator(new ErrorMappingFsCallRunner(errors));
  }

  private static enabled(value: boolean | undefined): boolean {
    return value ?? false;
  }

  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
    base: Ro<TouchTimes>,
    requested: string,
  ): Promise<boolean> {
    const noDereference: boolean = TouchOperator.enabled(input.noDereference);
    const modifyOnly: boolean = TouchOperator.enabled(input.modifyOnly);
    const accessOnly: boolean = TouchOperator.enabled(input.accessOnly);
    const target: ResolvedTarget = noDereference
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveForWrite(requested);
    const stats: Stats | undefined = await this.prepare(
      ctx,
      input,
      target,
    );
    if (typeof stats === 'undefined') {
      return false;
    }
    const atime: Date = modifyOnly ? stats.atime : base.atime;
    const mtime: Date = accessOnly ? stats.mtime : base.mtime;
    const times: TouchTimes = { atime, mtime };
    await this.setTimes(
      target.full,
      times,
      noDereference,
    );
    return true;
  }

  private async prepare(
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
    target: Ro<ResolvedTarget>,
  ): Promise<Stats | undefined> {
    const existing: Stats | undefined = await this.optional.read(
      ctx.sandbox,
      target.full,
      target.requested,
    );
    const kind: 'directory' | 'file' = existing?.isDirectory() ?? false ? 'directory' : 'file';
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(target.full, kind),
      target,
    }]);
    if (typeof existing === 'undefined' && !TouchOperator.enabled(input.noCreate)) {
      return await this.creator.create(
        this.runtime,
        ctx.sandbox,
        target.full,
        target.requested,
      );
    }
    return existing;
  }

  private async setTimes(
    full: string,
    times: Ro<TouchTimes>,
    noDereference: boolean,
  ): Promise<void> {
    try {
      if (noDereference) {
        await this.runtime.fs.lutimes(
          full,
          times.atime,
          times.mtime,
        );
        return;
      }
      await this.runtime.fs.utimes(
        full,
        times.atime,
        times.mtime,
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
