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
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { magic1000 } from '../magic-numbers.js';

type IdLookup = readonly [
  string,
  (value: string) => Promise<number>,
  number,
];
type InvalidIdLookup = readonly [(value: string) => Promise<number>, string];
type UserInfo = DeepReadonly<os.UserInfo<string>>;

const idLookups = async function idLookups(user: UserInfo): Promise<readonly IdLookup[]> {
  return [
    [
      '1000',
      resolveUid,
      magic1000,
    ],
    [
      '1000',
      resolveGid,
      magic1000,
    ],
    [
      user.username,
      resolveUid,
      user.uid,
    ],
    [
      String(user.gid),
      resolveGid,
      user.gid,
    ],
    [
      await lookupGroup(user.gid),
      resolveGid,
      user.gid,
    ],
  ];
};

const checkIdLookup = async function checkIdLookup(lookup: DeepReadonly<IdLookup>): Promise<void> {
  const [
    value,
    resolve,
    expected,
  ] = lookup;
  expect(await resolve(value)).toBe(expected);
};

const checkInvalidId = async function checkInvalidId(entry: DeepReadonly<InvalidIdLookup>): Promise<void> {
  const [
    resolve,
    value,
  ] = entry;
  await expectCode(resolve(value), 'invalid');
};

const idResolutionCase = async function idResolutionCase(): Promise<void> {
  const lookups: readonly IdLookup[] = await idLookups(os.userInfo());
  await eachSequential(lookups, checkIdLookup);
  const invalid: readonly InvalidIdLookup[] = [
    [resolveUid, 'definitely-not-a-user'],
    [resolveGid, 'definitely-not-a-group'],
  ];
  await eachSequential(invalid, checkInvalidId);
};

export const ID_RESOLUTION: readonly Case[] = caseRows([['resolves numeric and named ids', idResolutionCase]]);
