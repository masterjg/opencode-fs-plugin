import * as path from 'node:path';
import { BoundedDirectoryCopier } from '@/core/fs/copy/operations/bounded-directory-copier.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { errorSupport } from '@support/error-support.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { GuardedFileCopier } from '@/core/fs/copy/entries/guarded-file-copier.js';
import { ImmediateLimiter } from '@/core/fs/copy/policy/immediate-limiter.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '@/core/fs/copy/policy/limited-optional-lstat-reader.js';
import { ModeTimeMetadataPreserver } from '@/core/fs/copy/entries/mode-time-metadata-preserver.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { RecursiveTreeCopier } from '@/core/fs/copy/operations/recursive-tree-copier.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import { RuntimeSourceStatsReader } from '@/core/fs/copy/entries/runtime-source-stats-reader.js';
import { SafeCopyPolicy } from '@/core/fs/copy/policy/safe-copy-policy.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SymlinkTargetCopier } from '@/core/fs/copy/operations/symlink-target-copier.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

interface CopyStorageServices {
  readonly calls: ErrorMappingFsCallRunner;
  readonly ensureParent: RuntimeParentDirectoryEnsurer;
  readonly errors: ErrnoErrorNormalizer;
  readonly limiter: ImmediateLimiter;
  readonly optionalLstat: LimitedOptionalLstatReader;
  readonly policy: SafeCopyPolicy;
  readonly preserver: ModeTimeMetadataPreserver;
  readonly sourceStats: RuntimeSourceStatsReader;
}

interface EntryCopiers {
  readonly directoryCopier: BoundedDirectoryCopier;
  readonly fileCopier: GuardedFileCopier;
  readonly linkCopier: SymlinkTargetCopier;
}

interface CopyFixture extends CopyStorageServices, EntryCopiers {
  readonly mkdir: (relative: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly symlink: (relative: string, target: string) => Promise<string>;
  readonly treeCopier: RecursiveTreeCopier;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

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

const createFileCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): GuardedFileCopier => new GuardedFileCopier({
  ...storage,
  ensureParent: storage.ensureParent,
  runtime,
});

const createLinkCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): SymlinkTargetCopier => new SymlinkTargetCopier({
  ...storage,
  runtime,
});

const createDirectoryCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): BoundedDirectoryCopier => new BoundedDirectoryCopier({
  ...storage,
  ensurer: storage.ensureParent,
  runtime,
});

const createEntryCopiers = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): EntryCopiers => ({
  directoryCopier: createDirectoryCopier(runtime, storage),
  fileCopier: createFileCopier(runtime, storage),
  linkCopier: createLinkCopier(runtime, storage),
});

const makeMkdir = function makeMkdir(runtime: Ro<Runtime>, root: string): (relative: string) => Promise<string> {
  return async (relative: string): Promise<string> => {
    const full: string = path.join(root, relative);
    await runtime.fs.mkdir(full, { recursive: true });
    return full;
  };
};

const makeFixture = (
  runtime: Ro<Runtime>,
  root: string,
): CopyFixture => {
  const storage = createStorageServices(runtime);
  const copiers = createEntryCopiers(runtime, storage);
  const abortChecker = new FsAbortSignalChecker();
  const treeCopier = new RecursiveTreeCopier({
    abortChecker,
    directoryCopier: copiers.directoryCopier,
    fileCopier: copiers.fileCopier,
    immediateLimiter: storage.limiter,
    linkCopier: copiers.linkCopier,
    policy: storage.policy,
    sourceStats: storage.sourceStats,
  });
  return {
    ...storage,
    ...copiers,
    mkdir: makeMkdir(runtime, root),
    root,
    runtime,
    symlink: sandboxSupport.makeLink(runtime, root),
    treeCopier,
    write: sandboxSupport.makeWriter(runtime, root),
  };
};

const withCopyFixture = async (
  run: (fixture: Ro<CopyFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withRootRuntime('fs-copy-', async (runtime, root): Promise<void> => {
    await run(makeFixture(runtime, root));
  });
};

const counter = (): { readonly count: () => number; readonly onSkip: () => void } => {
  let count: number = ZERO;
  return {
    count: (): number => count,
    onSkip: (): void => {
      count += ONE;
    },
  };
};

/** Shared copy-operation fixtures and chunk recorder helpers. */
export const copySupport = {
  codedError: errorSupport.codedError,
  counter,
  failingCopy: errorSupport.failingFs,
  makeFixture,
  withCopyFixture,
};
