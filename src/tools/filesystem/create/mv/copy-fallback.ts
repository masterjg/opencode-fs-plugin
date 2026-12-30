import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Input as MvInput } from '@/tools/filesystem/create/mv/input.js';
import type { Job as MvJob } from '@/tools/filesystem/create/mv/job.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from '@/core/fs/copy/operations/tree-copier.js';
import { TreeCopyAssembler } from '@/core/fs/copy/operations/tree-copy-assembler.js';

/**
 * Cross-device mv fallback using copy-then-remove with skip guards.
 */
export class CopyFallback extends RuntimeService {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly tree: Ro<TreeCopier>;

  /**
   * Creates the copy fallback instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime,
    });
    this.tree = new TreeCopyAssembler().create(runtime);
  }

  /**
   * Asserts the transferred.
   *
   * @param job The job input.
   * @param outcome The outcome input.
   */
  private static assertTransferred(
    job: Ro<MvJob>,
    outcome: Ro<{ readonly copied: number; readonly skipped: number }>,
  ): void {
    if (outcome.copied === CollectionSizes.empty) {
      throw new FsError(`Cross-device move did not transfer "${job.requested}"; source preserved.`, 'cross-device');
    }
    if (outcome.skipped > CollectionSizes.empty) {
      throw new FsError(
        `Cross-device move left a partial destination at "${job.destination}"; source "${job.requested}" preserved.`,
        'cross-device',
      );
    }
  }

  /**
   * Moves the configured value.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @param input The input argument.
   */
  public async move(
    ctx: Ro<RunContext>,
    job: Ro<MvJob>,
    input: Ro<MvInput>,
  ): Promise<void> {
    await this.assertDestination(job);
    const limiter: Ro<CopyLimiter> = ctx.tasks.createLimiter();
    const skipped: { count: number } = { count: CollectionSizes.empty };
    const copied: number = await this.tree.copyTree(job.target.full, job.destination, {
      concurrency: ctx.concurrency,
      dereference: false,
      limiter,
      noClobber: input.noClobber ?? false,

      /**
       * Handles the on skip operation.
       */
      onSkip: (): void => {
        skipped.count += SequenceIndexes.next;
      },
      preserve: true,
      recursive: true,
      signal: ctx.signal,
      update: input.update ?? false,
    });
    CopyFallback.assertTransferred(job, {
      copied,
      skipped: skipped.count,
    });
    await this.runtime.fs.rm(job.target.full, {
      force: true,
      recursive: true,
    });
  }

  /**
   * Asserts the destination.
   *
   * @param job The job input.
   */
  private async assertDestination(job: Ro<MvJob>): Promise<void> {
    const destinationStats: Stats | undefined = await this.metadata.optionalLstat(job.destination);
    if (destinationStats?.isSymbolicLink() ?? false) {
      throw new FsError(`Refusing to move across devices onto a symbolic link: "${job.destination}".`, 'invalid');
    }
  }
}
