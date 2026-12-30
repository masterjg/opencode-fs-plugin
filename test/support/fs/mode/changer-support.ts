import { DirectoryHandleModeChanger } from '@/core/fs/mode/directory-handle-mode-changer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

type ModeChangerRun = (
  runtime: Ro<TestRuntime>,
  root: string,
  changer: Ro<DirectoryHandleModeChanger>,
) => Promise<void> | void;

/**
 * Handles the with changer operation.
 *
 * @param run The run input.
 */
const withChanger = async (run: ModeChangerRun): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const root: string = await runtime.createTempRoot('fs-nofollow-');
    const changer = new DirectoryHandleModeChanger(runtime, new ErrnoErrorNormalizer());
    await run(
      runtime,
      root,
      changer,
    );
  });
};

/**
 * Fixture helper for no-follow mode changer tests.
 */
export const changerSupport = { withChanger };
