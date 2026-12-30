import * as path from 'node:path';
import { componentFactory as copyComponentFactory } from '@support/fs/copy/component-factory.js';
import type { StorageServices as CopyStorageServices } from './storage-services.js';
import type { EntryCopiers } from './entry-copiers.js';
import { errorSupport } from '@support/error-support.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { RecordingCounts } from '@support/recording-counts.js';
import { RecursiveTreeCopier } from '@/core/fs/copy/operations/recursive-tree-copier.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

interface CopyFixture extends CopyStorageServices, EntryCopiers {
  readonly mkdir: (relative: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly symlink: (relative: string, target: string) => Promise<string>;
  readonly treeCopier: RecursiveTreeCopier;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/**
 * Creates the mkdir.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @returns The resulting value.
 */
const makeMkdir = function makeMkdir(runtime: Ro<Runtime>, root: string): (relative: string) => Promise<string> {
  return async (relative: string): Promise<string> => {
    const full: string = path.join(root, relative);
    await runtime.fs.mkdir(full, { recursive: true });
    return full;
  };
};

/**
 * Creates the fixture.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @returns The resulting value.
 */
const makeFixture = (
  runtime: Ro<Runtime>,
  root: string,
): CopyFixture => {
  const storage = copyComponentFactory.createStorageServices(runtime);
  const copiers = copyComponentFactory.createEntryCopiers(runtime, storage);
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

/**
 * Handles the with copy fixture operation.
 *
 * @param run The run input.
 */
const withCopyFixture = async (
  run: (fixture: Ro<CopyFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withRootRuntime('fs-copy-', async (runtime, root): Promise<void> => {
    await run(makeFixture(runtime, root));
  });
};

/**
 * Handles the counter operation.
 *
 * @returns The resulting value.
 */
const counter = (): { readonly count: () => number; readonly onSkip: () => void } => {
  let count: number = RecordingCounts.initial;
  return {
    /**
     * Handles the count operation.
     *
     * @returns The resulting value.
     */
    count: (): number => count,

    /**
     * Handles the on skip operation.
     */
    onSkip: (): void => {
      count += RecordingCounts.perEvent;
    },
  };
};

/**
 * Shared copy-operation fixtures and chunk recorder helpers.
 */
export const support = {
  codedError: errorSupport.codedError,
  counter,
  failingCopy: errorSupport.failingFs,
  makeFixture,
  withCopyFixture,
};
