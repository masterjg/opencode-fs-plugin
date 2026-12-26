import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { RecordingPermissionGate } from './recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';

interface MetadataFixture {
  readonly gate: RecordingPermissionGate;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly reader: RuntimeFileMetadataReader;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

const missingError = (): FsError => new FsError('missing path', 'not-found');

const createLoop = async (
  link: (relative: string, target: string) => Promise<string>,
  root: string,
): Promise<void> => {
  const first: string = path.join(root, 'a');
  const second: string = path.join(root, 'b');
  await link('a', second);
  await link('b', first);
};

const withMetadataReader = async (
  run: (fixture: Ro<MetadataFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const reader = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime: fixture.runtime,
    });
    await run({
      gate: new RecordingPermissionGate(),
      link: fixture.link,
      reader,
      root: fixture.root,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
      write: fixture.write,
    });
  });
};

/** Shared file-metadata reader fixtures and missing-error factory. */
export const fileMetadataSupport = {
  createLoop,
  missingError,
  withMetadataReader,
};
