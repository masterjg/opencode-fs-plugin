import * as path from 'node:path';
import { BoundedDirectoryCopier } from '@/core/fs/copy/copy-directory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { GuardedFileCopier } from '@/core/fs/copy/copy-file.js';
import { ImmediateLimiter } from '@/core/fs/copy/immediate.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { LimitedOptionalLstatReader } from '@/core/fs/copy/lstat-optional.js';
import { ModeTimeMetadataPreserver } from '@/core/fs/copy/preserve.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RecursiveTreeCopier } from '@/core/fs/copy/copy-tree.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/ensure-parent.js';
import { RuntimeSourceStatsReader } from '@/core/fs/copy/source-stats.js';
import { SafeCopyPolicy } from '@/core/fs/copy/safe-copy-policy.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import { SymlinkTargetCopier } from '@/core/fs/copy/copy-link.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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
  ensureParent: storage.ensureParent,
  errors: storage.errors,
  optionalLstat: storage.optionalLstat,
  policy: storage.policy,
  preserver: storage.preserver,
  runtime,
});

const createLinkCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): SymlinkTargetCopier => new SymlinkTargetCopier({
  calls: storage.calls,
  ensureParent: storage.ensureParent,
  errors: storage.errors,
  runtime,
});

const createDirectoryCopier = (
  runtime: Ro<Runtime>,
  storage: Ro<CopyStorageServices>,
): BoundedDirectoryCopier => new BoundedDirectoryCopier({
  calls: storage.calls,
  ensurer: storage.ensureParent,
  optionalLstat: storage.optionalLstat,
  policy: storage.policy,
  preserver: storage.preserver,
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

const codedError = (code: string, message: string): Error => Object.assign(new Error(message), { code });

const failingCopy = (code: string, message: string): () => Promise<void> => async (): Promise<void> => {
  await Promise.resolve();
  throw Object.assign(new Error(message), { code });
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

/** Shared copy-operation fixtures and fault helpers. */
export const copySupport = {
  codedError,
  counter,
  failingCopy,
  makeFixture,
  withCopyFixture,
};
