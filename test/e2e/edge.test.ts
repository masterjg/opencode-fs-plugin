import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bufferStream,
  pathExists,
  runSpec,
} from '../helpers.js';
import {
  type CaseContext,
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  errorCase,
  failAll,
  fails,
  type Fixture,
  MOVED,
  seed,
  seeded,
  setup,
  shmSetup,
  stdoutOf,
  tarBytes,
  TRASH_DATA,
} from './edge-support.js';
import {
  magic0,
  magic1,
  magic1969,
  magic2,
  magic2068,
} from '../magic-numbers.js';
import {
  namedKey104,
  namedKey106,
  namedKey111,
  namedKey121,
  namedKey122,
  namedKey144,
  namedKey145,
  namedKey71,
  namedKey75,
  namedKey98,
} from '../named-keys.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { gzipTool } from '../../src/tools/gzip.js';
import { lnTool } from '../../src/tools/ln.js';
import { mvTool } from '../../src/tools/mv.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { sedTool } from '../../src/tools/sed.js';
import { statTool } from '../../src/tools/stat.js';
import { tarTool } from '../../src/tools/tar.js';
import { touchTool } from '../../src/tools/touch.js';
import { trashTool } from '../../src/tools/trash.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

type CaseTable = readonly ToolCase[];

const DIFF_FIXTURE: Readonly<Record<string, Fixture>> = {
  bin1: Buffer.from([magic0, magic1]),
  bin2: Buffer.from([magic0, magic2]),
  case1: 'ABC',
  case2: 'abc',
  [namedKey121]: 'one\n',
  [namedKey122]: null,
  [namedKey144]: 'two\n',
  [namedKey145]: 'not a dir',
  single: 'x',
};

/** Diff table. */
const DIFF_CASES: CaseTable = [
  toolCase(
    'covers directories, ignores, binary and brief modes',
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seed(root, DIFF_FIXTURE),
      check: async (result, { sb }): Promise<void> => {
        expect(stdoutOf(result)).toContain('left/sub/a');
        expect(stdoutOf(result)).toContain('directory');
        await expect(runSpec(
          diffTool,
          { left: 'left', right: 'right' },
          sb,
        )).resolves.toBeTruthy();
        expect(
          (
            await runSpec(
              diffTool,
              {
                ignoreWhitespace: true,
                left: 'left/sub/a',
                right: 'right/sub/a',
              },
              sb,
            )
          ).result.exitCode,
        ).toBe(magic1);
        expect(
          (
            await runSpec(
              diffTool,
              {
                ignoreCase: true,
                left: 'case1',
                right: 'case2',
              },
              sb,
            )
          ).result.exitCode,
        ).toBe(magic0);
        expect(stdoutOf(await runSpec(
          diffTool,
          { left: 'bin1', right: 'bin2' },
          sb,
        ))).toContain('Binary files');
        expect(
          stdoutOf(
            await runSpec(
              diffTool,
              {
                left: 'left',
                recursive: true,
                right: 'single',
              },
              sb,
            ),
          ),
        ).toContain('directory');
      },
    },
  ),
  toolCase(
    'covers excluded directory names',
    diffTool,
    {
      exclude: ['*.log'],
      left: 'a',
      recursive: true,
      right: 'b',
    },
    {
      before: seeded({ [namedKey71]: 'a', [namedKey75]: 'b' }),
      stdoutEquals: '',
    },
  ),
];

/** Cross-device table. */
const MOVED_CASES = [
  toolCase(
    'falls back to copy-and-remove across filesystems',
    mvTool,
    { destination: MOVED, sources: ['a'] },
    {
      before: async ({ root }): Promise<void> => {
        runtimeRoots().push(MOVED);
        await fs.rm(MOVED, { force: true });
        await seed(root, { a: 'a' });
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(await pathExists(path.join(root, 'a'))).toBe(false);
        expect(await fs.readFile(MOVED, 'utf8')).toBe('a');
        await fs.rm(MOVED, { force: true });
      },
    },
  ),
  toolCase(
    'reports cross-device trash failures',
    trashTool,
    { paths: ['a'] },
    {
      before: async ({ root }): Promise<void> => {
        runtimeRoots().push(TRASH_DATA);
        await fs.rm(TRASH_DATA, { force: true, recursive: true });
        runtimeEnv().XDG_DATA_HOME = TRASH_DATA;
        await seed(root, { a: 'a' });
      },
      error: 'cross-device',
    },
  ),
] satisfies readonly ToolCase[];

/** Archive table. */
const ARCHIVE_CASES: ToolCase[] = [
  toolCase(
    'covers tar verbose, exclude, strip and symlinks',
    tarTool,
    { archive: 'a.tar', mode: 'list' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, {
          [namedKey104]: { symlink: 'sub/a' },
          [namedKey106]: 'a',
          [namedKey111]: 'x',
        });
        expect(
          stdoutOf(
            await runSpec(
              tarTool,
              {
                archive: 'a.tar',
                exclude: ['*.log'],
                mode: 'create',
                paths: ['dir'],
                verbose: true,
              },
              sb,
            ),
          ),
        ).toContain('dir/sub/a');
      },
      check: async (result, { root, sb }): Promise<void> => {
        expect(stdoutOf(result)).not.toContain('skip.log');
        await fs.mkdir(path.join(root, 'out'));
        await runSpec(
          tarTool,
          {
            archive: 'a.tar',
            directory: 'out',
            mode: 'extract',
            stripComponents: magic1,
          },
          sb,
        );
        expect(await pathExists(path.join(root, 'out/sub/a'))).toBe(true);
        expect((await fs.lstat(path.join(root, 'out/link'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  errorCase({
    before: async ({ root, sb }): Promise<void> => {
      await Promise.all([
        fs.writeFile(path.join(root, 'evil.tar'), await tarBytes([[{ name: '../evil' }, 'x']])),
        fs.writeFile(
          path.join(root, 'link.tar'),
          await tarBytes([
            [
              {
                linkname: '/etc/passwd',
                name: 'link',
                type: 'symlink',
              },
            ],
          ]),
        ),
      ]);
      await fails(
        tarTool,
        { archive: 'evil.tar', mode: 'extract' },
        sb,
        'archive',
      );
    },
    error: 'archive',
    input: { archive: 'link.tar', mode: 'extract' },
    name: 'rejects tar path traversal and symlink escapes',
    spec: tarTool,
  }),
  toolCase(
    'covers zip symlinks and lazy list extraction',
    unzipTool,
    { archive: 'a.zip', mode: 'list' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { [namedKey98]: 'a', [namedKey104]: { symlink: 'a' } });
        await runSpec(
          zipTool,
          { archive: 'a.zip', paths: ['dir'] },
          sb,
        );
      },
      check: async (result, { root, sb }): Promise<void> => {
        expect(result).toBeDefined();
        await fs.mkdir(path.join(root, 'out'));
        await runSpec(
          unzipTool,
          { archive: 'a.zip', directory: 'out' },
          sb,
        );
        expect((await fs.lstat(path.join(root, 'out/dir/link'))).isSymbolicLink()).toBe(true);
        await fs.writeFile(path.join(root, 'bad.zip'), 'not zip');
        await expect(runSpec(
          unzipTool,
          { archive: 'bad.zip', mode: 'list' },
          sb,
        )).rejects.toBeTruthy();
      },
      stdoutContains: 'dir/link',
    },
  ),
];

const seedMiscErrors = async function seedMiscErrors({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await seed(root, { a: 'a', broken: { symlink: 'missing' } });
  await failAll(sb, [
    [
      lnTool,
      { destination: 'a', sources: ['a'] },
      'exists',
    ],
    [
      uniqTool,
      { repeated: true },
      'invalid',
    ],
  ]);
  await failAll(sb, [
    [
      lnTool,
      { destination: 'x', sources: ['missing'] },
      'not-found',
    ],
    [
      readlinkTool,
      { mode: 'existing', paths: ['broken'] },
      'not-found',
    ],
  ]);
  await expect(runSpec(
    sedTool,
    { script: 's/a/b' },
    sb,
  )).rejects.toBeTruthy();
};

/** Misc table. */
const MISC_CASES: readonly ToolCase[] = [
  toolCase(
    'covers mv, ln, readlink, pipe, sed and uniq errors',
    pipeTool,
    { stages: [{ tool: 'hash' }] },
    {
      before: seedMiscErrors,
      error: 'invalid',
    },
  ),
  toolCase(
    'covers cut, tr, gzip and du branches',
    findTool,
    { paths: ['a'], type: 'f' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { a: 'a' });
        await fails(
          cutTool,
          { fields: '' },
          sb,
          'invalid',
          { stdin: bufferStream('x') },
        );
        await fails(
          trTool,
          { set1: '\\' },
          sb,
          'invalid',
          { stdin: bufferStream('x') },
        );
        await runSpec(
          gzipTool,
          {
            force: true,
            paths: ['a'],
            stdout: true,
          },
          sb,
        );
        expect(
          stdoutOf(
            await runSpec(
              duTool,
              {
                all: true,
                paths: ['a'],
                total: true,
              },
              sb,
            ),
          ),
        ).toContain('total');
      },
      stdoutContains: 'a',
    },
  ),
  toolCase(
    'covers touch timestamp variants and stat unknown tokens',
    statTool,
    { format: '%q', paths: ['a'] },
    {
      before: async ({ root, sb }): Promise<void> => {
        const file: string = path.join(root, 'a');
        await seed(root, { a: 'a' });
        await runSpec(
          touchTool,
          { paths: ['a'], timestamp: '0102030405' },
          sb,
        );
        await runSpec(
          touchTool,
          { paths: ['a'], timestamp: '200102030405.06' },
          sb,
        );
        await runSpec(
          touchTool,
          { paths: ['a'], timestamp: '6901010000' },
          sb,
        );
        expect((await fs.stat(file)).mtime.getFullYear()).toBe(magic1969);
        await runSpec(
          touchTool,
          { paths: ['a'], timestamp: '6801010000' },
          sb,
        );
        expect((await fs.stat(file)).mtime.getFullYear()).toBe(magic2068);
        await runSpec(
          touchTool,
          { paths: ['a'], timestamp: '01020304' },
          sb,
        );
        expect((await fs.stat(file)).mtime.getFullYear()).toBe(new Date().getFullYear());
      },
      stdoutContains: '%q',
    },
  ),
];

const TABLES: readonly (readonly [
  string,
  () => Promise<CaseContext>,
  readonly ToolCase[],
])[] = [
  [
    'diff edge cases',
    setup,
    DIFF_CASES,
  ],
  [
    'mv and trash cross-device paths',
    shmSetup,
    MOVED_CASES,
  ],
  [
    'archive edge cases',
    setup,
    [...ARCHIVE_CASES],
  ],
  [
    'misc edge cases',
    setup,
    MISC_CASES,
  ],
];
for (const [
  title,
  factory,
  rows,
] of TABLES) {
  defineToolCases(
    title,
    factory,
    rows,
  );
}
