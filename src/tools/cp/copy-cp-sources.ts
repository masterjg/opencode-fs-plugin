import { BoundedDirectoryCopier } from '@/core/fs/copy/copy-directory.js';
import type { CopyOptions } from '@/core/fs/copy/copy-options.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { GuardedFileCopier } from '@/core/fs/copy/copy-file.js';
import { ImmediateLimiter } from '@/core/fs/copy/immediate.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '@/core/fs/copy/lstat-optional.js';
import { ModeTimeMetadataPreserver } from '@/core/fs/copy/preserve.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { RecursiveTreeCopier } from '@/core/fs/copy/copy-tree.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/ensure-parent.js';
import { RuntimeSourceStatsReader } from '@/core/fs/copy/source-stats.js';
import { SafeCopyPolicy } from '@/core/fs/copy/safe-copy-policy.js';
import { SymlinkTargetCopier } from '@/core/fs/copy/copy-link.js';
import type { TreeCopier } from '@/core/fs/copy/tree-copier.js';

interface CopyStorage {
  readonly calls: ErrorMappingFsCallRunner;
  readonly ensureParent: RuntimeParentDirectoryEnsurer;
  readonly errors: ErrnoErrorNormalizer;
  readonly numbers: NumericStatConverter;
  readonly optionalLstat: LimitedOptionalLstatReader;
  readonly policy: SafeCopyPolicy;
  readonly preserver: ModeTimeMetadataPreserver;
}

interface EntryCopiers {
  readonly directoryCopier: BoundedDirectoryCopier;
  readonly fileCopier: GuardedFileCopier;
  readonly linkCopier: SymlinkTargetCopier;
}

/** Safe recursive copy service composed from core copy collaborators. */
export class CpSourceCopier implements TreeCopier {
  private readonly tree: Ro<TreeCopier>;

  public constructor(runtime: Ro<Runtime>) {
    this.tree = CpSourceCopier.buildTree(runtime);
  }

  private static buildTree(runtime: Ro<Runtime>): TreeCopier {
    const storage = CpSourceCopier.createStorage(runtime);
    const copiers = CpSourceCopier.createCopiers(runtime, storage);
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

  private static createCopiers(runtime: Ro<Runtime>, storage: Ro<CopyStorage>): EntryCopiers {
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

  private static createStorage(runtime: Ro<Runtime>): CopyStorage {
    const errors = new ErrnoErrorNormalizer();
    const calls = new ErrorMappingFsCallRunner(errors);
    const numbers = new NumericStatConverter();
    const optionalLstat = new LimitedOptionalLstatReader(new RuntimeFileMetadataReader({
      errors,
      runtime,
    }));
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
      preserver: new ModeTimeMetadataPreserver({
        bitwise: new IntegerBitwiseOperations(),
        calls,
        numbers,
        runtime,
      }),
    };
  }

  public async copyTree(source: string, destination: string, options: Ro<CopyOptions>): Promise<number> {
    return await this.tree.copyTree(
      source,
      destination,
      options,
    );
  }
}
