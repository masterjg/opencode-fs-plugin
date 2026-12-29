import { BoundedDirectoryCopier } from './bounded-directory-copier.js';
import { ErrnoErrorNormalizer } from '../../../support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '../../paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '../../traversal/fs-abort-signal-checker.js';
import { GuardedFileCopier } from '../entries/guarded-file-copier.js';
import { ImmediateLimiter } from '../policy/immediate-limiter.js';
import { IntegerBitwiseOperations } from '../../../support/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '../policy/limited-optional-lstat-reader.js';
import { ModeTimeMetadataPreserver } from '../entries/mode-time-metadata-preserver.js';
import { NumericStatConverter } from '../../paths/metadata/numeric-stat-converter.js';
import { RecursiveTreeCopier } from './recursive-tree-copier.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Runtime } from '../../../runtime/runtime.js';
import { RuntimeFileMetadataReader } from '../../paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from './runtime-parent-directory-ensurer.js';
import { RuntimeSourceStatsReader } from '../entries/runtime-source-stats-reader.js';
import { SafeCopyPolicy } from '../policy/safe-copy-policy.js';
import { SymlinkTargetCopier } from './symlink-target-copier.js';
import type { TreeCopier } from './tree-copier.js';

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

/** Assembles recursive tree copiers from core copy collaborators. */
export class TreeCopyAssembler {
  private readonly builders: {
    readonly copiers: (runtime: Ro<Runtime>, storage: Readonly<CopyStorage>) => EntryCopiers;
    readonly storage: (runtime: Ro<Runtime>) => CopyStorage;
  } = {
    copiers: (
      runtime: Ro<Runtime>,
      storage: Readonly<CopyStorage>,
    ): EntryCopiers => TreeCopyAssembler.buildCopiers(runtime, storage),
    storage: (runtime: Ro<Runtime>): CopyStorage => TreeCopyAssembler.buildStorage(runtime),
  };

  private static buildCopiers(runtime: Ro<Runtime>, storage: Readonly<CopyStorage>): EntryCopiers {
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

  private static buildStorage(runtime: Ro<Runtime>): CopyStorage {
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

  public create(runtime: Ro<Runtime>): TreeCopier {
    const storage = this.builders.storage(runtime);
    const copiers = this.builders.copiers(runtime, storage);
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
}
