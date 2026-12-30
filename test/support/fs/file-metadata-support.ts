import * as path from 'node:path';
import { FsError } from '@/core/errors/fs-error.js';
import { readToolSupport } from '@support/tools/filesystem/read-tool-support.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';

interface MetadataFixture extends SandboxFixture<Runtime> {
  readonly gate: RecordingPermissionGate;
  readonly reader: RuntimeFileMetadataReader;
}

/**
 * Handles the missing error operation.
 *
 * @returns The resulting value.
 */
const missingError = (): FsError => new FsError('missing path', 'not-found');

/**
 * Creates the loop.
 *
 * @param link The link input.
 * @param root The root input.
 */
const createLoop = async (
  link: (relative: string, target: string) => Promise<string>,
  root: string,
): Promise<void> => {
  const first: string = path.join(root, 'a');
  const second: string = path.join(root, 'b');
  await link('a', second);
  await link('b', first);
};

/**
 * Handles the with metadata reader operation.
 *
 * @param run The run input.
 */
const withMetadataReader = async (
  run: (fixture: Ro<MetadataFixture>) => Promise<void> | void,
): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    const reader = new RuntimeFileMetadataReader({
      errors: fixture.errors,
      runtime: fixture.runtime,
    });
    await run({
      ...fixture,
      gate: new RecordingPermissionGate(),
      reader,
    });
  });
};

/**
 * Shared file-metadata reader fixtures and missing-error factory.
 */
export const fileMetadataSupport = {
  createLoop,
  missingError,
  withMetadataReader,
};
