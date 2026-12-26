import * as path from 'node:path';
import { expect, it } from 'vitest';
import { DefaultFileIdentityResolver } from '@/core/fs/ids/default-file-identity-resolver.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { TestRuntime } from '../../../support/test-runtime.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const makeFiles = async function makeFiles(
  runtime: Ro<TestRuntime>,
): Promise<{ readonly group: string; readonly user: string }> {
  const root: string = await runtime.createTempRoot('fs-ids-');
  const user: string = path.join(root, 'passwd');
  const group: string = path.join(root, 'group');
  await runtime.fs.writeFile(user, 'root:x:0:0:root:/root:/bin/sh\nuser:x:1000:1000::/home/user:/bin/sh\nbad\n');
  await runtime.fs.writeFile(group, 'root:x:0:\nusers:x:1000:\n');
  return { group, user };
};

it('looks up and resolves user and group ids with caching', async (): Promise<void> => {
  const runtime = new TestRuntime();
  try {
    const files = await makeFiles(runtime);
    const resolver = new DefaultFileIdentityResolver(runtime, files);
    const unknownId: number = TEN * THOUSAND;
    expect(await resolver.lookupUser(ZERO)).toBe('root');
    expect(await resolver.lookupUser(ZERO)).toBe('root');
    expect(await resolver.lookupUser(unknownId - TEN)).toBe(String(unknownId - TEN));
    expect(await resolver.lookupGroup(ZERO)).toBe('root');
    expect(await resolver.resolveUid('root')).toBe(ZERO);
    expect(await resolver.resolveUid(String(THOUSAND))).toBe(THOUSAND);
    expect(await resolver.resolveGid('users')).toBe(THOUSAND);
  } finally {
    await runtime.dispose();
  }
});

it('reports unknown names and falls back when id files are missing', async (): Promise<void> => {
  const runtime = new TestRuntime();
  try {
    const root: string = await runtime.createTempRoot('fs-ids-missing-');
    const missing = path.join(root, 'missing');
    const resolver = new DefaultFileIdentityResolver(runtime, { group: missing, user: missing });
    expect(await resolver.lookupUser(ZERO)).toBe(String(ZERO));
    expect(await resolver.lookupGroup(ZERO)).toBe(String(ZERO));
    await expect(resolver.resolveUid('nobody')).rejects.toBeInstanceOf(FsError);
    await expect(resolver.resolveGid('nogroup')).rejects.toMatchObject({ code: 'invalid' });
  } finally {
    await runtime.dispose();
  }
});
