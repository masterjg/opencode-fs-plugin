import { BoundedDirectoryCopier } from '@/core/fs/copy/operations/bounded-directory-copier.js';
import type { StorageServices as CopyStorageServices } from './storage-services.js';
import type { EntryCopiers } from './entry-copiers.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { GuardedFileCopier } from '@/core/fs/copy/entries/guarded-file-copier.js';
import { ImmediateLimiter } from '@/core/fs/copy/policy/immediate-limiter.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '@/core/fs/copy/policy/limited-optional-lstat-reader.js';
import { ModeTimeMetadataPreserver } from '@/core/fs/copy/entries/mode-time-metadata-preserver.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import { RuntimeSourceStatsReader } from '@/core/fs/copy/entries/runtime-source-stats-reader.js';
import { SafeCopyPolicy } from '@/core/fs/copy/policy/safe-copy-policy.js';
import { SymlinkTargetCopier } from '@/core/fs/copy/operations/symlink-target-copier.js';

/**
 * Creates the storage services.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const createStorageServices = (
  runtime: Ro<Runtime>,
): CopyStorageServices => {
  const errors = new ErrnoErrorNormalizer();
  const calls = new ErrorMappingFsCallRunner(errors);
  const metadata = new RuntimeFileMetadataReader({ errors, runtime });
  const optionalLstat = new LimitedOptionalLstatReader(metadata);
  const numbers = new NumericStatConverter();
  const policy = new SafeCopyPolicy({ numbers, optionalLstat });
  const sourceStats = new RuntimeSourceStatsReader({ calls, runtime });
  const ensureParent = new RuntimeParentDirectoryEnsurer({ calls, runtime });
  const preserver = new ModeTimeMetadataPreserver({
    bitwise: new IntegerBitwiseOperations(),
    calls,
    numbers,
    runtime,
  });
  return {
    calls,
    ensureParent,
    errors,
    limiter: new ImmediateLimiter(),
    optionalLstat,
    policy,
    preserver,
    sourceStats,
  };
};

/**
 * Creates the file copier.
 *
 * @param runtime The runtime input.
 * @param storage The storage input.
 * @returns The resulting value.
 */
const createFileCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): GuardedFileCopier => new GuardedFileCopier({
  ...storage,
  ensureParent: storage.ensureParent,
  runtime,
});

/**
 * Creates the link copier.
 *
 * @param runtime The runtime input.
 * @param storage The storage input.
 * @returns The resulting value.
 */
const createLinkCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): SymlinkTargetCopier => new SymlinkTargetCopier({
  ...storage,
  runtime,
});

/**
 * Creates the directory copier.
 *
 * @param runtime The runtime input.
 * @param storage The storage input.
 * @returns The resulting value.
 */
const createDirectoryCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): BoundedDirectoryCopier => new BoundedDirectoryCopier({
  ...storage,
  ensurer: storage.ensureParent,
  runtime,
});

/**
 * Creates the entry copiers.
 *
 * @param runtime The runtime input.
 * @param storage The storage input.
 * @returns The resulting value.
 */
const createEntryCopiers = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): EntryCopiers => ({
  directoryCopier: createDirectoryCopier(runtime, storage),
  fileCopier: createFileCopier(runtime, storage),
  linkCopier: createLinkCopier(runtime, storage),
});

/**
 * Shared copy-operation component factories for fixtures.
 */
export const componentFactory = {
  createEntryCopiers,
  createStorageServices,
};
