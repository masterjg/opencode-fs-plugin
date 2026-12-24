import * as os from 'node:os';
import {
  type Case,
  caseRows,
  expectCode,
} from './fsutil-support.js';
import {
  lookupGroup,
  resolveGid,
  resolveUid,
} from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const idResolutionCase = async function idResolutionCase(): Promise<void> {
  const user: DeepReadonly<os.UserInfo<string>> = os.userInfo();
  expect(await resolveUid('1000')).toBe(mv('magic1000'));
  expect(await resolveGid('1000')).toBe(mv('magic1000'));
  expect(await resolveUid(user.username)).toBe(user.uid);
  expect(await resolveGid(String(user.gid))).toBe(user.gid);
  expect(await resolveGid(await lookupGroup(user.gid))).toBe(user.gid);
  await expectCode(resolveUid('definitely-not-a-user'), 'invalid');
  await expectCode(resolveGid('definitely-not-a-group'), 'invalid');
};

export const ID_RESOLUTION: readonly Case[] = caseRows([['resolves numeric and named ids', idResolutionCase]]);
