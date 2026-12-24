import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  caseRow,
  execFileAsync,
  linkFor,
  withSocket,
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
import { magic5n, mv } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';

type StatResult = Awaited<ReturnType<typeof fs.lstat>>;

const unknownStats = function unknownStats(real: DeepReadonly<StatResult>): StatResult {
  const handler: ProxyHandler<StatResult> = {
    get: (target: DeepReadonly<StatResult>, property: string | symbol): unknown => {
      if (typeof property === 'string' && property.startsWith('is')) {
        return (): boolean => false;
      }
      return Reflect.get(target, property);
    },
  };
  return new Proxy(real, handler);
};

export const METADATA_HELPERS = [
  caseRow('looks up users, groups and names', async (): Promise<void> => {
    expect(await lookupUser(process.getuid?.() ?? mv('magic0'))).toBeTruthy();
    expect(await lookupUser(mv('magic999999'))).toBe('999999');
    expect(await lookupGroup(process.getgid?.() ?? mv('magic0'))).toBeTruthy();
    expect(await lookupGroup(mv('magic999999'))).toBe('999999');
  }),
  caseRow('formats dates, types and modes', async root => {
    await fs.writeFile(path.join(root, 'a'), 'x');
    expect(formatDate(new Date())).toMatch(/\w{3} [ \d]\d \d{2}:\d{2}/u);
    expect(formatDate(new Date('2024-01-05T09:07:00'), new Date('2024-01-06T00:00:00'))).toBe('Jan  5 09:07');
    expect(formatDate(new Date('2000-01-01T00:00:00Z'))).toContain('2000');
    await linkFor(root)('link', path.join(root, 'a'));
    const typed: Map<string, string> = new Map([
      ['a', 'regular file'],
      ['.', 'directory'],
      ['link', 'symbolic link'],
    ]);
    await eachSequential([...typed.entries()], async ([relative, expected]): Promise<void> => {
      expect(typeName(await fs.lstat(path.join(root, relative)))).toBe(expected);
    });
    expect(modeString(await fs.lstat(path.join(root, 'a')))).toMatch(/^-/u);
    expect([num(mv('magic5')), num(magic5n)]).toEqual([mv('magic5'), mv('magic5')]);
    expect(typeName(unknownStats(await fs.lstat(path.join(root, 'a'))))).toBe('unknown');
  }),
  caseRow('detects sockets, fifos and subpaths', async root => {
    await execFileAsync('mkfifo', [path.join(root, 'fifo-type')]);
    expect(typeName(await fs.lstat(path.join(root, 'fifo-type')))).toBe('fifo');
    await withSocket(root, async (socketPath): Promise<void> => {
      expect(typeName(await fs.lstat(socketPath))).toBe('socket');
    });
    expect([
      isSubpath(root, path.join(root, 'a')),
      isSubpath(root, path.join(root, '../a')),
    ]).toEqual([true, false]);
    expect([
      isExists(Object.assign(new Error('x'), { code: 'EEXIST' })),
      isExists(new Error('x')),
    ]).toEqual([true, false]);
  }),
];
