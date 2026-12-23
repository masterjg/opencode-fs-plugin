import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  type Case,
  caseRows,
  execFileAsync,
  expectCode,
  type Group,
  makeLink,
  runCase,
} from './fsutil-support.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  formatDate,
  isExists,
  isSubpath,
  lookupGroup,
  lookupUser,
  modeString,
  num,
  resolveGid,
  resolveUid,
  typeName,
} from '../../src/core/fsutil.js';
import {
  magic0,
  magic1000,
  magic5,
  magic5n,
  magic999999,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

const ID_RESOLUTION = caseRows([
  [
    'resolves numeric and named ids',
    async (): Promise<void> => {
      const user = os.userInfo();
      const lookups: readonly [
        string,
        (value: string) => Promise<number>,
        number,
      ][] = [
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
      await eachSequential(lookups, async ([
        value,
        resolve,
        expected,
      ]): Promise<void> => {
        expect(await resolve(value)).toBe(expected);
      });
      const invalid: readonly [(value: string) => Promise<number>, string][] = [
        [resolveUid, 'definitely-not-a-user'],
        [resolveGid, 'definitely-not-a-group'],
      ];
      await eachSequential(invalid, async ([resolve, value]): Promise<void> => {
        await expectCode(resolve(value), 'invalid');
      });
    },
  ],
]);

const METADATA_HELPERS = [
  [
    'looks up users, groups and names',
    async (): Promise<void> => {
      const lookups: readonly [
        (id: number) => Promise<string>,
        number,
        (value: string) => void,
      ][] = [
        [
          lookupUser,
          process.getuid?.() ?? magic0,
          (value: string): void => {
            expect(value).toBeTruthy();
          },
        ],
        [
          lookupUser,
          magic999999,
          (value: string): void => {
            expect(value).toBe('999999');
          },
        ],
        [
          lookupGroup,
          process.getgid?.() ?? magic0,
          (value: string): void => {
            expect(value).toBeTruthy();
          },
        ],
        [
          lookupGroup,
          magic999999,
          (value: string): void => {
            expect(value).toBe('999999');
          },
        ],
      ];
      await eachSequential(lookups, async ([
        lookup,
        id,
        check,
      ]): Promise<void> => {
        check(await lookup(id));
      });
    },
  ],
  [
    'formats dates, types and modes',
    async (root: string): Promise<void> => {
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
      const real: Awaited<ReturnType<typeof fs.lstat>> = await fs.lstat(path.join(root, 'a'));
      const unknown = new Proxy(real, {
        get: (target: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>, property: string | symbol): unknown => {
          if (typeof property === 'string' && property.startsWith('is')) {
            return (): boolean => false;
          }
          const value: unknown = Reflect.get(target, property);
          return value;
        },
      });
      expect(typeName(unknown)).toBe('unknown');
    },
  ],
  [
    'detects sockets, fifos and subpaths',
    async (root: string): Promise<void> => {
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
    },
  ],
] satisfies readonly Case[];

const GROUPS: readonly Group[] = [
  { cases: ID_RESOLUTION, name: 'fsutil id resolution' },
  { cases: METADATA_HELPERS, name: 'fsutil metadata helpers' },
];

describe.each(GROUPS)('$name', (group: DeepReadonly<Group>): void => {
  for (const [name, run] of group.cases) {
    it(name, async (): Promise<void> => await runCase(run));
  }
});
