import * as path from 'node:path';
import { expect, it } from 'vitest';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { idFixtures } from '@support/tools/system/process/id-fixtures.js';
import { Handler as IdHandler } from '@/tools/system/id/handler.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NodeCredentialReader } from '@/tools/system/id/node-credential-reader.js';
import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';
import { SystemIdentityReader } from '@/tools/system/id/system-identity-reader.js';

it('reads credentials with id and user-info fallbacks', (): void => {
  /**
   * Handles the info operation.
   *
   * @returns The resulting value.
   */
  const info = (): { gid: number; uid: number } => ({ gid: idFixtures.fallbackGid, uid: idFixtures.fallbackUid });
  expect(new NodeCredentialReader(
    () => idFixtures.userUid,
    () => idFixtures.primaryGid,
    info,
  ).read())
    .toEqual({ gid: idFixtures.primaryGid, uid: idFixtures.userUid });
  const fallbackUidReader = new NodeCredentialReader(
    () => NO_VALUE,
    () => idFixtures.primaryGid,
    info,
  );
  expect(fallbackUidReader.read())
    .toEqual({ gid: idFixtures.primaryGid, uid: idFixtures.fallbackUid });
  expect(new NodeCredentialReader(
    () => idFixtures.userUid,
    () => NO_VALUE,
    info,
  ).read())
    .toEqual({ gid: idFixtures.fallbackGid, uid: idFixtures.userUid });
  expect(new NodeCredentialReader(
    () => NO_VALUE,
    () => NO_VALUE,
    info,
  ).read())
    .toEqual({ gid: idFixtures.fallbackGid, uid: idFixtures.fallbackUid });
  const defaults = new NodeCredentialReader().read();
  expect(Number.isInteger(defaults.uid)).toBe(true);
});

it('reads credential fallbacks from default user info', (): void => {
  const fallback = new NodeCredentialReader(() => NO_VALUE, () => NO_VALUE).read();
  expect(Number.isInteger(fallback.gid)).toBe(true);
});

it('reads sorted supplemental groups from the group file', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const groupsPath: string = await fixture.write('groups', idFixtures.groupsText);
    const reader = new SystemIdentityReader(
      fixture.runtime,
      idFixtures.identity,
      idFixtures.credentials,
      groupsPath,
    );
    expect(await reader.read()).toEqual({
      gid: idFixtures.primaryGid,
      group: `g${String(idFixtures.primaryGid)}`,
      groups: [
        { gid: idFixtures.earlierGid, name: 'early' },
        { gid: idFixtures.primaryGid, name: 'primary' },
        { gid: idFixtures.extraGid, name: 'extra' },
      ],
      uid: idFixtures.userUid,
      user: idFixtures.userName,
    });
  });
});

it('falls back to the primary group when the group file is missing', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const missing: string = path.join(fixture.root, 'missing-groups');
    const fallback = new SystemIdentityReader(
      fixture.runtime,
      idFixtures.identity,
      {
        /**
         * Implements the configured callback.
         *
         * @returns The resulting value.
         */
        read: (): ProcessCredentials => ({
          gid: idFixtures.missingGroupGid,
          uid: idFixtures.userUid,
        }),
      },
      missing,
    );
    expect(await fallback.read()).toEqual({
      gid: idFixtures.missingGroupGid,
      group: `g${String(idFixtures.missingGroupGid)}`,
      groups: [{ gid: idFixtures.missingGroupGid, name: `g${String(idFixtures.missingGroupGid)}` }],
      uid: idFixtures.userUid,
      user: idFixtures.userName,
    });
  });
});

it('runs the id handler for full and single-field results', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const handler = new IdHandler(idFixtures.reader);
    const full = await handler.execute(fixture.ctx, {});
    expect(curlSystemSupport.text(full))
      .toBe('uid=7(alice) gid=100(primary) groups=50(early),200(extra)\n');
    expect(full.metadata).toEqual({
      gid: idFixtures.primaryGid,
      groups: idFixtures.state.groups,
      uid: idFixtures.userUid,
    });
    const user = await handler.execute(fixture.ctx, { only: 'user' });
    expect(curlSystemSupport.text(user)).toBe('7\n');
    expect(user.metadata).toEqual({ uid: idFixtures.userUid });
    const group = await handler.execute(fixture.ctx, { only: 'group' });
    expect(curlSystemSupport.text(group)).toBe('100\n');
    expect(group.metadata).toEqual({ gid: idFixtures.primaryGid });
    const groups = await handler.execute(fixture.ctx, { only: 'groups' });
    expect(curlSystemSupport.text(groups)).toBe('50 200\n');
    expect(groups.metadata).toEqual({ groups: idFixtures.state.groups });
    expect(fixture.permission.trusted).toContainEqual(['*']);
  });
});
