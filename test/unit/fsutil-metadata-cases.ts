import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  type Case,
  execFileAsync,
  makeLink,
} from './fsutil-support.js';
import {
  formatDate,
  isExists,
  isSubpath,
  lookupGroup,
  lookupUser,
  modeString,
  num,
  typeName,
} from '../../src/core/fsutil.js';
import {
  magic0,
  magic5,
  magic5n,
  magic999999,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';

type NameCheck = (value: string) => void;
type NameLookup = readonly [
  (id: number) => Promise<string>,
  number,
  NameCheck,
];
type StatResult = Awaited<ReturnType<typeof fs.lstat>>;

const expectTruthy = (value: string): void => {
  expect(value).toBeTruthy();
};

const expectIdString = (value: string): void => {
  expect(value).toBe('999999');
};

const nameLookups = function nameLookups(): readonly NameLookup[] {
  return [
    [
      lookupUser,
      process.getuid?.() ?? magic0,
      expectTruthy,
    ],
    [
      lookupUser,
      magic999999,
      expectIdString,
    ],
    [
      lookupGroup,
      process.getgid?.() ?? magic0,
      expectTruthy,
    ],
    [
      lookupGroup,
      magic999999,
      expectIdString,
    ],
  ];
};

const checkNameLookup = async function checkNameLookup(lookup: DeepReadonly<NameLookup>): Promise<void> {
  const [
    lookupFn,
    id,
    check,
  ] = lookup;
  check(await lookupFn(id));
};

const metadataLookupsCase = async function metadataLookupsCase(): Promise<void> {
  await eachSequential(nameLookups(), checkNameLookup);
};

const unknownStats = function unknownStats(real: DeepReadonly<StatResult>): StatResult {
  return new Proxy(real, {
    get: (target: DeepReadonly<StatResult>, property: string | symbol): unknown => {
      if (typeof property === 'string' && property.startsWith('is')) {
        return (): boolean => false;
      }
      const value: unknown = Reflect.get(target, property);
      return value;
    },
  });
};

const formatsCase = async function formatsCase(root: string): Promise<void> {
  await fs.writeFile(path.join(root, 'a'), 'x');
  expect(formatDate(new Date())).toMatch(/\w{3} [ \d]\d \d{2}:\d{2}/u);
  expect(formatDate(new Date('2024-01-05T09:07:00'), new Date('2024-01-06T00:00:00'))).toBe('Jan  5 09:07');
  expect(formatDate(new Date('2000-01-01T00:00:00Z'))).toContain('2000');
  await makeLink(
    root,
    'link',
    path.join(root, 'a'),
  );
  const typed: readonly [string, string][] = [
    ['a', 'regular file'],
    ['.', 'directory'],
    ['link', 'symbolic link'],
  ];
  await eachSequential(typed, async ([relative, expected]): Promise<void> => {
    expect(typeName(await fs.lstat(path.join(root, relative)))).toBe(expected);
  });
  expect(modeString(await fs.lstat(path.join(root, 'a')))).toMatch(/^-/u);
  expect(num(magic5)).toBe(magic5);
  expect(num(magic5n)).toBe(magic5);
  expect(typeName(unknownStats(await fs.lstat(path.join(root, 'a'))))).toBe('unknown');
};

const specialTypesCase = async function specialTypesCase(root: string): Promise<void> {
  const fifo: string = path.join(root, 'fifo-type');
  await execFileAsync('mkfifo', [fifo]);
  expect(typeName(await fs.lstat(fifo))).toBe('fifo');
  const socketPath: string = path.join(root, 'sock');
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
    server.listen(socketPath, resolve);
  });
  expect(typeName(await fs.lstat(socketPath))).toBe('socket');
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
    server.close((): void => resolve());
  });
  expect(isSubpath(root, path.join(root, 'a'))).toBe(true);
  expect(isSubpath(root, path.join(root, '../a'))).toBe(false);
  expect(isExists(Object.assign(new Error('x'), { code: 'EEXIST' }))).toBe(true);
  expect(isExists(new Error('x'))).toBe(false);
};

export const METADATA_HELPERS = [
  ['looks up users, groups and names', metadataLookupsCase],
  ['formats dates, types and modes', formatsCase],
  ['detects sockets, fifos and subpaths', specialTypesCase],
] satisfies readonly Case[];
