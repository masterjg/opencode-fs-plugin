import * as path from 'node:path';
import { expect, it } from 'vitest';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { Reader as IdentityReader } from '@/tools/system/id/identity/reader.js';
import type { State as IdentityState } from '@/tools/system/id/identity/state.js';
import { Handler as IdHandler } from '@/tools/system/id/handler.js';
import { IdTool } from '@/tools/system/id-tool.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { NodeCredentialReader } from '@/tools/system/id/node-credential-reader.js';
import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';
import { SystemIdentityReader } from '@/tools/system/id/system-identity-reader.js';

const EARLIER_GID = 50;
const EXTRA_GID = 200;
const OTHER_GID = 300;
const PRIMARY_GID = 100;
const USER_UID = 7;
const FALLBACK_GID = 9;
const FALLBACK_UID = 11;
const MISSING_GROUP_GID = 500;
const PASSWD_PATH = '/etc/passwd';
const USER_NAME = `u${String(USER_UID)}`;
const GROUPS_TEXT = [
  'badline',
  `primary:x:${String(PRIMARY_GID)}:nobody`,
  `extra:x:${String(EXTRA_GID)}:${USER_NAME},bob`,
  `other:x:${String(OTHER_GID)}:carol`,
  `early:x:${String(EARLIER_GID)}:${USER_NAME}`,
].join('\n');
const STATE: IdentityState = {
  gid: PRIMARY_GID,
  group: 'primary',
  groups: [{ gid: EARLIER_GID, name: 'early' }, { gid: EXTRA_GID, name: 'extra' }],
  uid: USER_UID,
  user: 'alice',
};
const CREDENTIALS = { read: (): ProcessCredentials => ({ gid: PRIMARY_GID, uid: USER_UID }) };
const READER: IdentityReader = {
  read: async (): Promise<IdentityState> => {
    await Promise.resolve();
    return STATE;
  },
};
const IDENTITY: FileIdentityResolver = {
  lookupGroup: async (gid: number): Promise<string> => {
    await Promise.resolve();
    return `g${String(gid)}`;
  },
  lookupUser: async (uid: number): Promise<string> => {
    await Promise.resolve();
    return `u${String(uid)}`;
  },
  resolveGid: async (value: string): Promise<number> => {
    await Promise.resolve();
    return Number(value);
  },
  resolveUid: async (value: string): Promise<number> => {
    await Promise.resolve();
    return Number(value);
  },
};

it('reads credentials with id and user-info fallbacks', (): void => {
  const info = (): { gid: number; uid: number } => ({ gid: FALLBACK_GID, uid: FALLBACK_UID });
  expect(new NodeCredentialReader(
    () => USER_UID,
    () => PRIMARY_GID,
    info,
  ).read())
    .toEqual({ gid: PRIMARY_GID, uid: USER_UID });
  expect(new NodeCredentialReader(
    () => NO_VALUE,
    () => PRIMARY_GID,
    info,
  ).read())
    .toEqual({ gid: PRIMARY_GID, uid: FALLBACK_UID });
  expect(new NodeCredentialReader(
    () => USER_UID,
    () => NO_VALUE,
    info,
  ).read())
    .toEqual({ gid: FALLBACK_GID, uid: USER_UID });
  expect(new NodeCredentialReader(
    () => NO_VALUE,
    () => NO_VALUE,
    info,
  ).read())
    .toEqual({ gid: FALLBACK_GID, uid: FALLBACK_UID });
  const defaults = new NodeCredentialReader().read();
  expect(Number.isInteger(defaults.uid)).toBe(true);
});

it('reads credential fallbacks from default user info', (): void => {
  const fallback = new NodeCredentialReader(() => NO_VALUE, () => NO_VALUE).read();
  expect(Number.isInteger(fallback.gid)).toBe(true);
});

it('reads sorted supplemental groups from the group file', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const groupsPath: string = await fixture.write('groups', GROUPS_TEXT);
    const reader = new SystemIdentityReader(
      fixture.runtime,
      IDENTITY,
      CREDENTIALS,
      groupsPath,
    );
    expect(await reader.read()).toEqual({
      gid: PRIMARY_GID,
      group: `g${String(PRIMARY_GID)}`,
      groups: [
        { gid: EARLIER_GID, name: 'early' },
        { gid: PRIMARY_GID, name: 'primary' },
        { gid: EXTRA_GID, name: 'extra' },
      ],
      uid: USER_UID,
      user: USER_NAME,
    });
  });
});

it('falls back to the primary group when the group file is missing', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const missing: string = path.join(fixture.root, 'missing-groups');
    const fallback = new SystemIdentityReader(
      fixture.runtime,
      IDENTITY,
      { read: (): ProcessCredentials => ({ gid: MISSING_GROUP_GID, uid: USER_UID }) },
      missing,
    );
    expect(await fallback.read()).toEqual({
      gid: MISSING_GROUP_GID,
      group: `g${String(MISSING_GROUP_GID)}`,
      groups: [{ gid: MISSING_GROUP_GID, name: `g${String(MISSING_GROUP_GID)}` }],
      uid: USER_UID,
      user: USER_NAME,
    });
  });
});

it('runs the id handler for full and single-field results', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const handler = new IdHandler(READER);
    const full = await handler.execute(fixture.ctx, {});
    expect(curlSystemSupport.text(full))
      .toBe('uid=7(alice) gid=100(primary) groups=50(early),200(extra)\n');
    expect(full.metadata).toEqual({
      gid: PRIMARY_GID,
      groups: STATE.groups,
      uid: USER_UID,
    });
    const user = await handler.execute(fixture.ctx, { only: 'user' });
    expect(curlSystemSupport.text(user)).toBe('7\n');
    expect(user.metadata).toEqual({ uid: USER_UID });
    const group = await handler.execute(fixture.ctx, { only: 'group' });
    expect(curlSystemSupport.text(group)).toBe('100\n');
    expect(group.metadata).toEqual({ gid: PRIMARY_GID });
    const groups = await handler.execute(fixture.ctx, { only: 'groups' });
    expect(curlSystemSupport.text(groups)).toBe('50 200\n');
    expect(groups.metadata).toEqual({ groups: STATE.groups });
    expect(fixture.permission.trusted).toContainEqual(['*']);
  });
});

it('exposes the id tool and reads default identity files through runtime overrides', async (): Promise<void> => {
  const tool = new IdTool();
  expect(tool.description).toContain('uid');
  expect(tool).toMatchObject({
    mutates: false,
    name: 'id',
    pipeable: false,
    schema: { type: 'object' },
  });
  const readFile = async (file: string): Promise<string> => {
    await Promise.resolve();
    return file === PASSWD_PATH
      ? 'root:x:0:0::/root:/bin/sh\nuser:x:1000:1000::/home/user:/bin/sh\n'
      : 'root:x:0:\nusers:x:1000:user\n';
  };
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const result = await curlSystemSupport.calls(tool, fixture).invoke({ only: 'user' });
    expect(curlSystemSupport.text(result)).toMatch(/^\d+\n$/u);
    const uid: unknown = result.metadata.uid;
    expect(typeof uid).toBe('number');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  }, { fs: { readFile } });
});
