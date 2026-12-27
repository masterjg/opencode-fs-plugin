import { BoundedDirectoryCopier } from '@/core/fs/copy/copy-directory.js';
import type { CopyLimiter } from '@/core/fs/copy/copy-limiter.js';
import type { CrossDeviceFallback } from './mv-cross-device.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { GuardedFileCopier } from '@/core/fs/copy/copy-file.js';
import { ImmediateLimiter } from '@/core/fs/copy/immediate.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '@/core/fs/copy/lstat-optional.js';
import { ModeTimeMetadataPreserver } from '@/core/fs/copy/preserve.js';
import type { MvInput } from './mv-input.js';
import type { MvJob } from './mv-job.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RecursiveTreeCopier } from '@/core/fs/copy/copy-tree.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/ensure-parent.js';
import { RuntimeSourceStatsReader } from '@/core/fs/copy/source-stats.js';
import { SafeCopyPolicy } from '@/core/fs/copy/safe-copy-policy.js';
import type { Stats } from 'node:fs';
import { SymlinkTargetCopier } from '@/core/fs/copy/copy-link.js';
import type { TreeCopier } from '@/core/fs/copy/tree-copier.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface MvStorage {
  readonly calls: ErrorMappingFsCallRunner;
  readonly ensureParent: RuntimeParentDirectoryEnsurer;
  readonly errors: ErrorNormalizer;
  readonly numbers: NumericStatConverter;
  readonly optionalLstat: LimitedOptionalLstatReader;
  readonly policy: SafeCopyPolicy;
  readonly preserver: ModeTimeMetadataPreserver;
}
interface MvCopiers {
  readonly directoryCopier: BoundedDirectoryCopier;
  readonly fileCopier: GuardedFileCopier;
  readonly linkCopier: SymlinkTargetCopier;
}

/** Cross-device mv fallback using copy-then-remove with skip guards. */
export class MvCopyFallback implements CrossDeviceFallback {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly runtime: Ro<Runtime>;

  private readonly tree: Ro<TreeCopier>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
    this.metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime,
    });
    this.tree = MvCopyFallback.createTree(runtime, this.metadata);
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

  private static createCopiers(runtime: Ro<Runtime>, storage: Ro<MvStorage>): MvCopiers {
    return {
      directoryCopier: new BoundedDirectoryCopier({
        calls: storage.calls,
        ensurer: storage.ensureParent,
        optionalLstat: storage.optionalLstat,
        policy: storage.policy,
        preserver: storage.preserver,
        runtime,
      }),
      fileCopier: new GuardedFileCopier({
        ensureParent: storage.ensureParent,
        errors: storage.errors,
        optionalLstat: storage.optionalLstat,
        policy: storage.policy,
        preserver: storage.preserver,
        runtime,
      }),
      linkCopier: new SymlinkTargetCopier({
        calls: storage.calls,
        ensureParent: storage.ensureParent,
        errors: storage.errors,
        runtime,
      }),
    };
  }

  private static createPreserver(
    calls: Ro<ErrorMappingFsCallRunner>,
    numbers: Ro<NumericStatConverter>,
    runtime: Ro<Runtime>,
  ): ModeTimeMetadataPreserver {
    return new ModeTimeMetadataPreserver({
      bitwise: new IntegerBitwiseOperations(),
      calls,
      numbers,
      runtime,
    });
  }

  private static createStorage(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>): MvStorage {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    const calls = new ErrorMappingFsCallRunner(errors);
    const numbers = new NumericStatConverter();
    const optionalLstat = new LimitedOptionalLstatReader(metadata);
    const policy = new SafeCopyPolicy({
      numbers,
      optionalLstat,
    });
    return {
      calls,
      ensureParent: new RuntimeParentDirectoryEnsurer({
        calls,
        runtime,
      }),
      errors,
      numbers,
      optionalLstat,
      policy,
      preserver: MvCopyFallback.createPreserver(
        calls,
        numbers,
        runtime,
      ),
    };
  }

  private static createTree(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>): TreeCopier {
    const storage = MvCopyFallback.createStorage(runtime, metadata);
    const copiers = MvCopyFallback.createCopiers(runtime, storage);
    return new RecursiveTreeCopier({
      abortChecker: new FsAbortSignalChecker(),
      directoryCopier: copiers.directoryCopier,
      fileCopier: copiers.fileCopier,
      immediateLimiter: new ImmediateLimiter(),
      linkCopier: copiers.linkCopier,
      policy: storage.policy,
      sourceStats: new RuntimeSourceStatsReader({
        calls: storage.calls,
        runtime,
      }),
    });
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
