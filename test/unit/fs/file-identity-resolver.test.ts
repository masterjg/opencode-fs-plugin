import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { identitySupport } from '@support/fs/identity-support.js';

const KNOWN_ID = 1000;
const ROOT_ID = 0;
const UNRESOLVED_USER_ID = 9_990;

it('looks up and resolves user and group ids with caching', async (): Promise<void> => {
  await identitySupport.withIdentityResolver(async (resolver): Promise<void> => {
    expect(await resolver.lookupUser(ROOT_ID)).toBe('root');
    expect(await resolver.lookupUser(ROOT_ID)).toBe('root');
    expect(await resolver.lookupUser(UNRESOLVED_USER_ID)).toBe(String(UNRESOLVED_USER_ID));
    expect(await resolver.lookupGroup(ROOT_ID)).toBe('root');
    expect(await resolver.resolveUid('root')).toBe(ROOT_ID);
    expect(await resolver.resolveUid(String(KNOWN_ID))).toBe(KNOWN_ID);
    expect(await resolver.resolveGid('users')).toBe(KNOWN_ID);
  });
});

it('reports unknown names and falls back when id files are missing', async (): Promise<void> => {
  await identitySupport.withMissingIdentityResolver(async (resolver): Promise<void> => {
    expect(await resolver.lookupUser(ROOT_ID)).toBe(String(ROOT_ID));
    expect(await resolver.lookupGroup(ROOT_ID)).toBe(String(ROOT_ID));
    await expect(resolver.resolveUid('nobody')).rejects.toBeInstanceOf(FsError);
    await expect(resolver.resolveGid('nogroup')).rejects.toMatchObject({ code: 'invalid' });
  });
});
