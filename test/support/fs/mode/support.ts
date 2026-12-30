import { fixtureCases as modeFixtureCases } from '@support/fs/mode/fixture-cases.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

/**
 * Handles the with mode codec operation.
 *
 * @param run The run input.
 */
const withModeCodec = async function withModeCodec(
  run: (codec: Ro<PosixFileModeCodec>, runtime: Ro<TestRuntime>) => void,
): Promise<void> {
  await withTestRuntime((runtime): void => {
    run(new PosixFileModeCodec(runtime), runtime);
  });
};

/**
 * Shared file mode parser, formatter, and codec fixtures.
 */
export const support = {
  ...modeFixtureCases,
  withModeCodec,
};
