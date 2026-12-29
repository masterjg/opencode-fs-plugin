import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { identitySupport } from '@support/fs/identity-support.js';
import { Values } from '@/core/support/numbers/values.js';

it('looks up and resolves user and group ids with caching', async (): Promise<void> => {
  await identitySupport.withIdentityResolver(async (resolver): Promise<void> => {
    const unknownId: number = Values.ten * Values.thousand;
    expect(await resolver.lookupUser(Digits.zero)).toBe('root');
    expect(await resolver.lookupUser(Digits.zero)).toBe('root');
    expect(await resolver.lookupUser(unknownId - Values.ten)).toBe(String(unknownId - Values.ten));
    expect(await resolver.lookupGroup(Digits.zero)).toBe('root');
    expect(await resolver.resolveUid('root')).toBe(Digits.zero);
    expect(await resolver.resolveUid(String(Values.thousand))).toBe(Values.thousand);
    expect(await resolver.resolveGid('users')).toBe(Values.thousand);
  });
});

it('reports unknown names and falls back when id files are missing', async (): Promise<void> => {
  await identitySupport.withMissingIdentityResolver(async (resolver): Promise<void> => {
    expect(await resolver.lookupUser(Digits.zero)).toBe(String(Digits.zero));
    expect(await resolver.lookupGroup(Digits.zero)).toBe(String(Digits.zero));
    await expect(resolver.resolveUid('nobody')).rejects.toBeInstanceOf(FsError);
    await expect(resolver.resolveGid('nogroup')).rejects.toMatchObject({ code: 'invalid' });
  });
});
