import * as path from 'node:path';
import type { Buf } from '@/core/readonly/buf.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';

/**
 * Writes the temp file.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @param name The name input.
 * @param content The content input.
 * @param mode The mode input.
 * @returns The resulting value.
 */
const writeTempFile = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
  content: string | Buf,
  mode?: number,
): Promise<string> => {
  const file: string = path.join(dir, name);
  await runtime.fs.writeFile(
    file,
    content,
    typeof mode === 'undefined' ? {} : { mode },
  );
  return file;
};

/**
 * Creates the temp dir.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @param name The name input.
 * @returns The resulting value.
 */
const makeTempDir = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
): Promise<string> => {
  const directory: string = path.join(dir, name);
  await runtime.fs.mkdir(directory, { recursive: true });
  return directory;
};

/**
 * Handles the link temp file operation.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @param name The name input.
 * @param target The target input.
 * @returns The resulting value.
 */
const linkTempFile = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
  target: string,
): Promise<string> => {
  const file: string = path.join(dir, name);
  await runtime.fs.symlink(target, file);
  return file;
};

/**
 * Creates the write method.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeWriteMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (
  name: string,
  content: string | Buf,
  mode?: number,
) => Promise<string> => async (
  name: string,
  content: string | Buf,
  mode?: number,
): Promise<string> => await writeTempFile(
  runtime,
  dir,
  name,
  content,
  mode,
);

/**
 * Creates the dir method.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeDirMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (name: string) => Promise<string> => async (name: string): Promise<string> => await makeTempDir(
  runtime,
  dir,
  name,
);

/**
 * Creates the link method.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeLinkMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (name: string, target: string) => Promise<string> => async (
  name: string,
  target: string,
): Promise<string> => await linkTempFile(
  runtime,
  dir,
  name,
  target,
);

/**
 * Shared file creation helpers for env-file fixtures.
 */
export const fileFixtureFiles = {
  link: makeLinkMethod,
  makeDir: makeDirMethod,
  write: makeWriteMethod,
};
