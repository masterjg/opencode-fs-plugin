import * as path from 'node:path';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

interface IdFiles {
  readonly group: string;
  readonly user: string;
}

const seedIdFiles = async function seedIdFiles(runtime: Ro<TestRuntime>): Promise<IdFiles> {
  const root: string = await runtime.createTempRoot('fs-ids-');

  const user: string = path.join(root, 'passwd');

  const group: string = path.join(root, 'group');
  await runtime.fs.writeFile(user, 'root:x:0:0:root:/root:/bin/sh\nuser:x:1000:1000::/home/user:/bin/sh\nbad\n');
  await runtime.fs.writeFile(group, 'root:x:0:\nusers:x:1000:\n');
  return { group, user };
};

const seedMissingFiles = async function seedMissingFiles(runtime: Ro<TestRuntime>): Promise<IdFiles> {
  const root: string = await runtime.createTempRoot('fs-ids-missing-');

  const missing: string = path.join(root, 'missing');
  return { group: missing, user: missing };
};

const withResolver = async function withResolver(
  createFiles: (runtime: Ro<TestRuntime>) => Promise<IdFiles>,
  run: (resolver: Ro<PasswdGroupIdentityResolver>) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime: Ro<TestRuntime>): Promise<void> => {
    const files: IdFiles = await createFiles(runtime);
    await run(new PasswdGroupIdentityResolver(runtime, files));
  });
};

const withIdentityResolver = async function withIdentityResolver(
  run: (resolver: Ro<PasswdGroupIdentityResolver>) => Promise<void>,
): Promise<void> {
  await withResolver(seedIdFiles, run);
};

const withMissingIdentityResolver = async function withMissingIdentityResolver(
  run: (resolver: Ro<PasswdGroupIdentityResolver>) => Promise<void>,
): Promise<void> {
  await withResolver(seedMissingFiles, run);
};

/** Shared identity resolver test fixtures. */
export const identitySupport = {
  withIdentityResolver,
  withMissingIdentityResolver,
};
