import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  entryPaths,
  execFileAsync,
  expectCode,
  expectFsError,
  expectInterrupted,
  expectWalks,
  type Group,
  hiddenEntries,
  makeLink,
  names,
  runCase,
  seed,
} from './fsutil-support.js';
import {
  type CopyOptions,
  copyTree,
  ensureParent,
  preserve,
  walkAll,
  type WalkEntry,
} from '../../src/core/fsutil.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic0o000,
  magic0o600,
  magic1,
  magic10000,
  magic2,
  magic300,
  magic4,
} from '../magic-numbers.js';
import {
  namedKey108,
  namedKey109,
  namedKey153,
  namedKey97,
  namedKey98,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { isLinkCopy } from '../../src/core/fsutil-copy-base.js';

const WALK_AND_COPY = [
  [
    'walks recursively with hidden and depth controls',
    async (root: string): Promise<void> => {
      await seed(root, {
        [namedKey97]: 'h',
        [namedKey98]: 'a',
        [namedKey108]: 'd',
      });
      const dir: string = path.join(root, 'dir');
      expect(await names(dir, { includeHidden: true, recursive: true })).toEqual(
        expect.arrayContaining([
          'a',
          '.hidden',
          'sub',
        ]),
      );
      await expectWalks(dir, [
        [
          { maxDepth: magic1, recursive: true },
          ['sub'],
          ['deep'],
        ],
        [
          { recursive: true },
          [],
          ['.hidden'],
        ],
        [
          { includeHidden: true, recursive: false },
          ['a'],
          ['deep'],
        ],
      ]);
      await expectFsError(walkAll(path.join(root, 'missing')));
    },
  ],
  [
    'walks symlinks when requested and stops on abort',
    async (root: string): Promise<void> => {
      await fs.mkdir(path.join(root, 'target'));
      await fs.writeFile(path.join(root, 'target/a'), 'a');
      await fs.mkdir(path.join(root, 'dir'));
      await makeLink(
        root,
        'dir/link',
        path.join(root, 'target'),
      );
      const dir: string = path.join(root, 'dir');
      expect(await names(dir, { followSymlinks: true, recursive: true })).toContain('a');
      await expectInterrupted(
        async (signal: DeepReadonly<AbortSignal>): Promise<WalkEntry[]> =>
          await walkAll(dir, { recursive: true, signal }),
      );
    },
  ],
  [
    'collects trees concurrently in depth-first order',
    async (root: string): Promise<void> => {
      await seed(root, {
        [namedKey97]: 'h',
        [namedKey98]: 'a',
        [namedKey109]: 'd',
      });
      const dir: string = path.join(root, 'dir');
      const sequential: string[] = entryPaths(await hiddenEntries(dir, magic1));
      const concurrent: WalkEntry[] = await hiddenEntries(dir, magic4);
      expect(entryPaths(concurrent)).toEqual(sequential);
      await expectWalks(dir, [
        [
          {
            concurrency: magic2,
            maxDepth: magic1,
            recursive: true,
          },
          [],
          ['deep'],
        ],
        [
          { concurrency: magic2, recursive: false },
          ['a', 'sub'],
          ['deep'],
        ],
      ]);
    },
  ],
  [
    'skips unreadable symlink targets while walking concurrently',
    async (root: string): Promise<void> => {
      await fs.mkdir(path.join(root, 'dir'), { recursive: true });
      await makeLink(
        root,
        'dir/dangling',
        'missing',
      );
      const dir: string = path.join(root, 'dir');
      expect(
        await names(dir, {
          concurrency: magic2,
          followSymlinks: true,
          recursive: true,
        }),
      ).not.toContain('dangling');
      expect(await names(dir, { concurrency: magic2, recursive: true })).toContain('dangling');
      await expectInterrupted(
        async (signal: DeepReadonly<AbortSignal>): Promise<WalkEntry[]> =>
          await walkAll(dir, { recursive: true, signal }),
      );
      await expectFsError(walkAll(path.join(root, 'missing'), { recursive: true }));
    },
  ],
  [
    'copies files, directories, symlinks and skips newer targets',
    async (root: string): Promise<void> => {
      await seed(root, { [namedKey153]: 'a' });
      await makeLink(
        root,
        'src/link',
        'sub/a',
      );
      const src: string = path.join(root, 'src');
      const dest: string = path.join(root, 'dest');
      const copied: number = await copyTree(src, dest, {
        concurrency: magic2,
        dereference: false,
        preserve: true,
        recursive: true,
      });
      expect(copied).toBeGreaterThan(magic0);
      expect((await fs.lstat(path.join(dest, 'link'))).isSymbolicLink()).toBe(true);
      expect(isLinkCopy(await fs.lstat(path.join(src, 'link')), { concurrency: magic1 })).toBe(false);
      expect(
        await copyTree(src, path.join(root, 'dest-default'), {
          concurrency: magic1,
          dereference: false,
          recursive: true,
        }),
      ).toBeGreaterThan(magic0);
      await fs.writeFile(path.join(root, 'newer'), 'new');
      await fs.utimes(
        path.join(root, 'newer'),
        new Date(),
        new Date(Date.now() + magic10000),
      );
      const copies: readonly [
        string,
        CopyOptions,
        number,
      ][] = [
        [
          'newer',
          { concurrency: magic1, update: true },
          magic0,
        ],
        [
          'existing',
          { concurrency: magic1 },
          magic1,
        ],
        [
          'existing',
          { concurrency: magic1, noClobber: true },
          magic0,
        ],
      ];
      await eachSequential(copies, async ([
        target,
        options,
        expected,
      ]): Promise<void> => {
        expect(await copyTree(
          path.join(src, 'sub/a'),
          path.join(root, target),
          options,
        )).toBe(expected);
      });
      await expectCode(copyTree(
        src,
        path.join(root, 'x'),
        { concurrency: magic1 },
      ), 'not-file');
      await expectInterrupted(
        async (signal: DeepReadonly<AbortSignal>): Promise<number> =>
          await copyTree(
            path.join(src, 'sub/a'),
            path.join(root, 'aborted'),
            { concurrency: magic1, signal },
          ),
      );
      await fs.writeFile(path.join(root, 'symlink-source'), 'x');
      await fs.unlink(path.join(root, 'existing'));
      await makeLink(
        root,
        'existing',
        path.join(root, 'symlink-source'),
      );
      expect(
        await copyTree(path.join(src, 'link'), path.join(root, 'existing'), {
          concurrency: magic1,
          dereference: false,
        }),
      ).toBe(magic1);
      expect((await fs.lstat(path.join(root, 'existing'))).isSymbolicLink()).toBe(true);
    },
  ],
  [
    'rejects special files and reports parent errors',
    async (root: string): Promise<void> => {
      const fifo: string = path.join(root, 'fifo');
      await execFileAsync('mkfifo', [fifo]);
      await expectCode(copyTree(
        fifo,
        path.join(root, 'copy'),
        { concurrency: magic1 },
      ), 'unsupported');
      await fs.writeFile(path.join(root, 'file'), 'x');
      await expectFsError(ensureParent(path.join(root, 'file/child')));
      await expectFsError(preserve(path.join(root, 'missing'), await fs.lstat(path.join(root, 'file'))));
    },
  ],
  [
    'maps copy failures for an existing target, a link loop and a long name',
    async (root: string): Promise<void> => {
      const source: string = path.join(root, 'src');
      await fs.mkdir(source);
      await fs.writeFile(path.join(source, 'a'), 'a');
      const blocker: string = path.join(root, 'blocker');
      await fs.writeFile(blocker, 'x');
      await expectCode(copyTree(
        source,
        blocker,
        { concurrency: magic1, recursive: true },
      ), 'exists');
      await makeLink(
        root,
        'loop',
        'loop',
      );
      const failures: readonly [
        string,
        string,
        CopyOptions,
        string,
      ][] = [
        [
          path.join(source, 'a'),
          path.join(
            root,
            'loop',
            'x',
          ),
          { concurrency: magic1 },
          'access',
        ],
        [
          path.join(source, 'a'),
          path.join(
            root,
            'loop',
            'x',
          ),
          { concurrency: magic1, update: true },
          'access',
        ],
      ];
      await eachSequential(failures, async ([
        from,
        to,
        options,
        code,
      ]): Promise<void> => {
        await expectCode(copyTree(
          from,
          to,
          options,
        ), code);
      });
      await makeLink(
        root,
        'src-link',
        path.join(source, 'a'),
      );
      await expectCode(
        copyTree(path.join(root, 'src-link'), path.join(root, 'x'.repeat(magic300)), {
          concurrency: magic1,
          dereference: false,
        }),
        'io',
      );
      const unreadable: string = path.join(root, 'unreadable.txt');
      await fs.writeFile(unreadable, 'x');
      await fs.chmod(unreadable, magic0o000);
      try {
        await expectCode(copyTree(
          unreadable,
          path.join(root, 'blocked-copy.txt'),
          { concurrency: magic1 },
        ), 'access');
      } finally {
        await fs.chmod(unreadable, magic0o600);
      }
    },
  ],
  [
    'reports a stat failure for a link loop and skips a dangling entry',
    async (root: string): Promise<void> => {
      const looping: string = path.join(root, 'looping');
      await fs.mkdir(looping);
      await makeLink(
        root,
        'looping/loop',
        'loop',
      );
      await expectCode(walkAll(looping, { followSymlinks: true }), 'access');
      const dangling: string = path.join(root, 'dangling');
      await fs.mkdir(dangling);
      await makeLink(
        root,
        'dangling/gone',
        'missing',
      );
      expect(await names(dangling, { followSymlinks: true, recursive: true })).toEqual([]);
    },
  ],
] satisfies readonly Case[];

const GROUPS: readonly Group[] = [{ cases: WALK_AND_COPY, name: 'fsutil walk and copy' }];

describe.each(GROUPS)('$name', (group: DeepReadonly<Group>): void => {
  for (const [name, run] of group.cases) {
    it(name, async (): Promise<void> => await runCase(run));
  }
});
