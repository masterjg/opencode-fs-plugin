import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { identitySupport } from '@support/fs/identity-support.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('looks up and resolves user and group ids with caching', async (): Promise<void> => {
  await identitySupport.withIdentityResolver(async (resolver): Promise<void> => {
    const unknownId: number = TEN * THOUSAND;
    expect(await resolver.lookupUser(ZERO)).toBe('root');
    expect(await resolver.lookupUser(ZERO)).toBe('root');
    expect(await resolver.lookupUser(unknownId - TEN)).toBe(String(unknownId - TEN));
    expect(await resolver.lookupGroup(ZERO)).toBe('root');
    expect(await resolver.resolveUid('root')).toBe(ZERO);
    expect(await resolver.resolveUid(String(THOUSAND))).toBe(THOUSAND);
    expect(await resolver.resolveGid('users')).toBe(THOUSAND);
  });
});

it('reports unknown names and falls back when id files are missing', async (): Promise<void> => {
  await identitySupport.withMissingIdentityResolver(async (resolver): Promise<void> => {
    expect(await resolver.lookupUser(ZERO)).toBe(String(ZERO));
    expect(await resolver.lookupGroup(ZERO)).toBe(String(ZERO));
    await expect(resolver.resolveUid('nobody')).rejects.toBeInstanceOf(FsError);
    await expect(resolver.resolveGid('nogroup')).rejects.toMatchObject({ code: 'invalid' });
  });
});
