import type { CopyLimiter } from '@/core/fs/copy/copy-limiter.js';
import type { CrossDeviceFallback } from './cross-device-fallback.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { MvInput } from './mv-input.js';
import type { MvJob } from './mv-job.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from '@/core/fs/copy/tree-copier.js';
import { TreeCopyAssembler } from '@/core/fs/copy/tree-copy-assembler.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Cross-device mv fallback using copy-then-remove with skip guards. */
export class MvCopyFallback extends RuntimeService implements CrossDeviceFallback {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly tree: Ro<TreeCopier>;

  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime,
    });
    this.tree = new TreeCopyAssembler().create(runtime);
  }

  private static assertTransferred(
    job: Ro<MvJob>,
    outcome: Ro<{ readonly copied: number; readonly skipped: number }>,
  ): void {
    if (outcome.copied === ZERO) {
      throw new FsError(`Cross-device move did not transfer "${job.requested}"; source preserved.`, 'cross-device');
    }
    if (outcome.skipped > ZERO) {
      throw new FsError(
        `Cross-device move left a partial destination at "${job.destination}"; source "${job.requested}" preserved.`,
        'cross-device',
      );
    }
  }

  public async move(
    ctx: Ro<RunContext>,
    job: Ro<MvJob>,
    input: Ro<MvInput>,
  ): Promise<void> {
    await this.assertDestination(job);
    const limiter: Ro<CopyLimiter> = ctx.tasks.createLimiter();
    const skipped: { count: number } = { count: ZERO };
    const copied: number = await this.tree.copyTree(job.target.full, job.destination, {
      concurrency: ctx.concurrency,
      dereference: false,
      limiter,
      noClobber: input.noClobber ?? false,
      onSkip: (): void => {
        skipped.count += ONE;
      },
      preserve: true,
      recursive: true,
      signal: ctx.signal,
      update: input.update ?? false,
    });
    MvCopyFallback.assertTransferred(job, {
      copied,
      skipped: skipped.count,
    });
    await this.runtime.fs.rm(job.target.full, {
      force: true,
      recursive: true,
    });
  }

  private async assertDestination(job: Ro<MvJob>): Promise<void> {
    const destinationStats: Stats | undefined = await this.metadata.optionalLstat(job.destination);
    if (destinationStats?.isSymbolicLink() ?? false) {
      throw new FsError(`Refusing to move across devices onto a symbolic link: "${job.destination}".`, 'invalid');
    }
  }
}
