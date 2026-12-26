import * as path from 'node:path';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { DefaultErrorNormalizer } from '@/core/support/errors/default-error-normalizer.js';
import { FileStreamWriter } from '@/core/runtime/stream/file-stream-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';

/** Builds a buffered stream reader with the default error normalizer. */
export const makeReader = (): BufferedStreamReader => new BufferedStreamReader(new DefaultErrorNormalizer());

/** Builds a file stream writer backed by the supplied test runtime. */
export const makeWriter = (runtime: Ro<TestRuntime>): FileStreamWriter => new FileStreamWriter(
  runtime,
  new DefaultErrorNormalizer(),
);

/** Seeds input files and returns their paths plus a missing path. */
export const seedReaderFiles = async function seedReaderFiles(
  runtime: Ro<TestRuntime>,
): Promise<{
  readonly first: string;
  readonly missing: string;
  readonly second: string;
}> {
  const root: string = await runtime.createTempRoot('fs-reader-');
  const first: string = path.join(root, 'first.txt');
  const second: string = path.join(root, 'second.txt');
  await runtime.fs.writeFile(first, 'one');
  await runtime.fs.writeFile(second, 'two');
  return {
    first,
    missing: path.join(root, 'missing.txt'),
    second,
  };
};

/** Seeds a temporary directory and returns valid and missing output paths. */
export const seedWriterFile = async function seedWriterFile(
  runtime: Ro<TestRuntime>,
): Promise<{ readonly file: string; readonly missing: string }> {
  const root: string = await runtime.createTempRoot('fs-writer-');
  return {
    file: path.join(root, 'out.txt'),
    missing: path.join(
      root,
      'missing',
      'out.txt',
    ),
  };
};
