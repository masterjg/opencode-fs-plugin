import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import { type Entry as CpioEntry, encode as encodeCpio } from '../../src/tools/cpio-format.js';
import {
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  failAll,
  fails,
  seed,
  seeded,
  setup,
  stdoutOf,
} from './edge-support.js';
import {
  magic0,
  magic0o000,
  magic0o120777,
  magic0o600,
  magic1,
  magic2,
  magic5000,
} from '../magic-numbers.js';
import {
  namedKey119,
  namedKey142,
  namedKey162,
  namedKey70,
  namedKey72,
  namedKey74,
} from '../named-keys.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import { arTool } from '../../src/tools/ar.js';
import { chownTool } from '../../src/tools/chown.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { cpTool } from '../../src/tools/cp.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { duTool } from '../../src/tools/du.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { runSpec } from '../helpers.js';

/** Long cpio payload size. */
const CPIO_LONG_SIZE: number = 5000;

/** Errno table. */
const ERRNO_CASES: readonly ToolCase[] = [
  toolCase(
    'maps archive read, member and extraction failures',
    arTool,
    {
      archive: 'nested.ar',
      mode: 'create',
      paths: ['a\\b'],
    },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, {
          a: 'x',
          dir: null,
          [namedKey72]: 'payload',
        });
        await failAll(sb, [
          [
            arTool,
            { archive: 'dir', mode: 'list' },
            'not-file',
          ],
          [
            cpioTool,
            { archive: 'dir', mode: 'list' },
            'not-file',
          ],
        ]);
      },
      check: async (result, { root, sb }): Promise<void> => {
        expect(result).toBeDefined();
        await seed(root, { secret: 'x' });
        runtimeCleanups().push(async (): Promise<void> => {
          await fs.chmod(path.join(root, 'secret'), magic0o600);
        });
        await fs.chmod(path.join(root, 'secret'), magic0o000);
        await fails(
          arTool,
          {
            archive: 'secret.ar',
            mode: 'create',
            paths: ['secret'],
          },
          sb,
          'access',
        );
        await fs.chmod(path.join(root, 'secret'), magic0o600);
        const entries: readonly CpioEntry[] = [
          {
            data: Buffer.from('a'.repeat(CPIO_LONG_SIZE)),
            gid: magic0,
            mode: magic0o120777,
            mtime: magic0,
            name: 'link',
            uid: magic0,
          },
        ];
        await fs.writeFile(path.join(root, 'long.cpio'), encodeCpio(entries));
        await runSpec(
          cpioTool,
          {
            archive: 'nested.cpio',
            mode: 'create',
            paths: ['a\\b'],
          },
          sb,
        );
        await failAll(sb, [
          [
            arTool,
            { archive: 'nested.ar', mode: 'extract' },
            'exists',
          ],
          [
            cpioTool,
            { archive: 'nested.cpio', mode: 'extract' },
            'exists',
          ],
          [
            cpioTool,
            { archive: 'long.cpio', mode: 'extract' },
            'io',
          ],
        ]);
      },
    },
  ),
  toolCase(
    'rethrows a non-missing symlink referent error',
    cpTool,
    {
      archive: true,
      destination: 'copy',
      sources: ['loop'],
    },
    {
      before: seeded({ loop: { symlink: 'loop' }, src: 'x' }),
      error: 'access',
    },
  ),
  toolCase(
    'maps a directory input read failure',
    ddTool,
    { input: 'dir', output: 'out.bin' },
    {
      before: seeded({ dir: null }),
      error: 'not-file',
    },
  ),
  toolCase(
    'maps an unreadable diff input and reports one-sided entries',
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { locked: 'b', open: 'a' });
        await fs.chmod(path.join(root, 'locked'), magic0o000);
        try {
          await fails(
            diffTool,
            { left: 'open', right: 'locked' },
            sb,
            'access',
          );
        } finally {
          await fs.chmod(path.join(root, 'locked'), magic0o600);
        }
        await seed(root, { [namedKey119]: 'a', [namedKey142]: 'b' });
      },
      check: async (result, { root }): Promise<void> => {
        await Promise.resolve();
        expect(stdoutOf(result)).toContain(`Only in ${path.join(root, 'left')}: only-left`);
        expect(stdoutOf(result)).toContain(`Only in ${path.join(root, 'right')}: only-right`);
      },
    },
  ),
  toolCase(
    'dedupes hard links and stays on one filesystem',
    duTool,
    {
      follow: true,
      oneFileSystem: true,
      paths: ['.'],
    },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { [namedKey162]: 'x'.repeat(magic5000) });
        await fs.link(path.join(root, 'tree/a'), path.join(root, 'tree/b'));
        const rows: string[] = stdoutOf(await runSpec(
          duTool,
          { all: true, paths: ['.'] },
          sb,
        ))
          .trim()
          .split('\n')
          .filter(
            (line: string): boolean =>
              line.endsWith(path.join(root, 'tree/a')) || line.endsWith(path.join(root, 'tree/b')),
          );
        expect(rows).toHaveLength(magic2);
        expect(rows.filter((line: string): boolean => line.startsWith('0\t'))).toHaveLength(magic1);
        const shm: string = await fs.mkdtemp('/dev/shm/fs-plugin-du-');
        runtimeRoots().push(shm);
        await seed(shm, { far: 'z' });
        await fs.symlink(shm, path.join(root, 'mnt'));
      },
      check: async (result, { root, sb }): Promise<void> => {
        const across: string = stdoutOf(await runSpec(
          duTool,
          { follow: true, paths: ['.'] },
          sb,
        ));
        expect(across).toContain(path.join(root, 'mnt'));
        expect(stdoutOf(result).includes(path.join(root, 'mnt'))).toBe(false);
      },
    },
  ),
  toolCase(
    'covers default paths, shallow roots and special file types',
    findTool,
    { paths: ['.'], type: 'l' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { [namedKey70]: 'a', [namedKey74]: 'b' });
        expect((await runSpec(
          findTool,
          { name: '*.txt' },
          sb,
        )).result.metadata.found).toBe(magic2);
        expect(
          (
            await runSpec(
              findTool,
              {
                maxDepth: magic0,
                name: 'a.txt',
                paths: ['.'],
              },
              sb,
            )
          ).result.metadata.found,
        ).toBe(magic0);
        expect((await runSpec(
          findTool,
          { name: 'b.txt', paths: ['a.txt'] },
          sb,
        )).result.metadata.found).toBe(magic0);
        const fifo: string = path.join(root, 'pipe');
        await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
          execFile('mkfifo', [fifo], (error: DeepReadonly<Error | null>): void => {
            if (error === null) {
              resolve();
            } else {
              reject(errorOf(error));
            }
          });
        });
        expect((await runSpec(
          findTool,
          { paths: ['.'], type: 'p' },
          sb,
        )).result.metadata.found).toBe(magic1);
        const socket: string = path.join(root, 'sock');
        const server: net.Server = net.createServer();
        await new Promise<void>((resolve: () => void): void => {
          server.listen(socket, resolve);
        });
        try {
          expect((await runSpec(
            findTool,
            { paths: ['.'], type: 's' },
            sb,
          )).result.metadata.found).toBe(magic1);
        } finally {
          await new Promise<void>((resolve: () => void): void => {
            server.close((): void => resolve());
          });
        }
        await fs.symlink('a.txt', path.join(root, 'link'));
      },
      metadata: { found: magic1 },
    },
  ),
  toolCase(
    'maps an ownership change failure',
    chownTool,
    { paths: ['owned'], uid: magic0 },
    {
      before: seeded({ owned: 'x' }),
      error: 'access',
    },
  ),
];

defineToolCases(
  'tool errno coverage',
  setup,
  ERRNO_CASES,
);
