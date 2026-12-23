import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import { expect, vi } from 'vitest';
import {
  fileFaultRow,
  harness,
  type Row,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
  magic100,
  magic4,
  magic50,
  magic5000,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { birthStats } from './tool-fault-mapping-fixtures.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { faultRuntime } from './fault-proxy.js';
import { findmntTool } from '../../src/tools/findmnt.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import { sedTool } from '../../src/tools/sed.js';
import { statTool } from '../../src/tools/stat.js';
import { syncTool } from '../../src/tools/sync.js';
import { tailTool } from '../../src/tools/tail.js';
import { tarTool } from '../../src/tools/tar.js';
import { touchTool } from '../../src/tools/touch.js';
import { trashTool } from '../../src/tools/trash.js';
import { truncateTool } from '../../src/tools/truncate.js';

vi.mock(
  'node:fs/promises',
  async (importOriginal: <T = unknown>() => Promise<T>): Promise<typeof fs> =>
    await (await import('./fault-mock.js')).wrapFsMock(importOriginal),
);
installFaultRuntime();
const DSL_GROUPS: readonly (readonly [string, readonly Row[]])[] = [
  [
    's-z tool fault coverage',
    [
      fileFaultRow('maps a sync open failure', syncTool, { paths: ['sync.txt'] }, 'sync.txt', {
        code: 'EACCES',
        op: 'open',
        path: 'sync.txt',
      }),
      [
        'falls back to the root mount when mountinfo is unreadable',
        statTool,
        { format: '%m', paths: ['mount.txt'] },
        {
          before: async ({ root }): Promise<void> => {
            await harness.put(root, 'mount.txt');
            harness.add({
              code: 'EACCES',
              op: 'readFile',
              path: '/proc/self/mountinfo',
            });
          },
          stdoutEquals: '/',
        },
      ],
      fileFaultRow(
        'maps a statfs failure to an access error',
        statTool,
        { filesystem: true, paths: ['space.txt'] },
        'space.txt',
        {
          code: 'EACCES',
          op: 'statfs',
          path: 'space.txt',
        },
      ),
      [
        'maps an unreadable zip archive',
        unzipTool,
        { archive: 'broken.zip', mode: 'list' },
        {
          before: async ({ root }): Promise<void> => {
            harness.add({
              code: 'EACCES',
              op: 'readFile',
              path: 'broken.zip',
            });
            await harness.put(root, 'broken.zip');
          },
          error: 'access',
        },
      ],
      [
        'maps a mountinfo read failure',
        findmntTool,
        {},
        'io',
        (): void => {
          harness.add({
            code: 'EIO',
            op: 'readFile',
            path: '/proc/self/mountinfo',
          });
        },
      ],
    ],
  ],
];

const sedCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const file: string = await harness.put(
    root,
    'edit.txt',
    'foo\n',
  );
  await harness.fault(
    sedTool,
    {
      inPlace: true,
      paths: ['edit.txt'],
      script: 's/foo/bar/',
    },
    sb,
    {
      code: 'EACCES',
      op: 'readFile',
      path: 'edit.txt',
    },
  );
  const tolerated = await harness.runFault(
    sedTool,
    {
      inPlace: true,
      paths: ['edit.txt'],
      script: 's/foo/bar/',
    },
    sb,
    {
      code: 'EPERM',
      op: 'chmod',
      path: 'opencode-sed-',
    },
  );
  expect(tolerated.result.metadata.files).toEqual(['edit.txt']);
  expect(await fs.readFile(file, 'utf8')).toBe('bar\n');
  await harness.fault(
    sedTool,
    {
      inPlace: true,
      paths: ['edit.txt'],
      script: 's/bar/baz/',
    },
    sb,
    {
      code: 'EACCES',
      op: 'rename',
      path: 'opencode-sed-',
    },
  );
};

const touchCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'touch.txt');
  await harness.fault(touchTool, { paths: ['touch.txt'] }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'touch.txt',
    skip: magic1,
  });
  await harness.fault(touchTool, { paths: ['added.txt'] }, sb, {
    code: 'EACCES',
    op: 'open',
    path: 'added.txt',
  });
  await harness.fault(touchTool, { paths: ['touch.txt'] }, sb, {
    code: 'EPERM',
    op: 'utimes',
    path: 'touch.txt',
  });
};

const truncateCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(
    root,
    'cut.txt',
    'abcdef',
  );
  await harness.fault(truncateTool, { paths: ['cut.txt'], size: '2' }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'cut.txt',
    skip: magic1,
  });
  await harness.fault(truncateTool, { paths: ['fresh.txt'], size: '0' }, sb, {
    code: 'EACCES',
    op: 'open',
    path: 'fresh.txt',
  });
  await harness.fault(truncateTool, { paths: ['cut.txt'], size: '3' }, sb, {
    code: 'EACCES',
    op: 'truncate',
    path: 'cut.txt',
  });
};

const trashCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const previousDataHome: string | undefined = faultRuntime().env.XDG_DATA_HOME;
  faultRuntime().env.XDG_DATA_HOME = path.join(root, 'data');
  try {
    await harness.put(
      root,
      'a.txt',
      'a',
    );
    await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
      code: 'EACCES',
      op: 'mkdir',
      path: 'Trash/files',
    });
    await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
      code: 'EACCES',
      op: 'writeFile',
      path: '.trashinfo',
    });
    harness.add({
      code: 'EXDEV',
      op: 'rename',
      path: 'a.txt',
    });
    await harness.fault(
      trashTool,
      { paths: ['a.txt'] },
      sb,
      {
        code: 'EACCES',
        op: 'unlink',
        path: '.trashinfo',
      },
      'cross-device',
    );
    await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
      code: 'EACCES',
      op: 'rename',
      path: 'a.txt',
    });
  } finally {
    if (previousDataHome === NO_VALUE) {
      delete faultRuntime().env.XDG_DATA_HOME;
    } else {
      faultRuntime().env.XDG_DATA_HOME = previousDataHome;
    }
  }
};

const statSymlinkCase = async function statSymlinkCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(root, 'a.txt');
  await fs.symlink('a.txt', path.join(root, 'link'));
  const linked = await runSpec(
    statTool,
    { paths: ['link'] },
    sb,
  );
  expect(linked.result.stdout.toString()).toContain("'link' -> 'a.txt'");
  const followed = await runSpec(
    statTool,
    { follow: true, paths: ['link'] },
    sb,
  );
  expect(followed.result.stdout.toString()).not.toContain('->');
  const names = await runSpec(
    statTool,
    { format: '%N', paths: ['a.txt', 'link'] },
    sb,
  );
  expect(names.result.stdout.toString()).toContain("'link' -> 'a.txt'");
  expect(names.result.stdout.toString()).toContain("'a.txt'");
  const unreadable = await harness.runFault(statTool, { paths: ['link'] }, sb, {
    code: 'EACCES',
    op: 'readlink',
    path: 'link',
  });
  expect(unreadable.result.stdout.toString()).not.toContain('->');
};

const birthTimeCase = async function birthTimeCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(root, 'birth.txt');
  const fake: Record<string, unknown> = birthStats();
  const formatted = await harness.runFault(statTool, { format: '%w', paths: ['birth.txt'] }, sb, {
    op: 'lstat',
    path: 'birth.txt',
    skip: magic1,
    value: fake,
  });
  expect(formatted.result.stdout.toString()).toBe('-');
  const plain = await harness.runFault(statTool, { paths: ['birth.txt'] }, sb, {
    op: 'lstat',
    path: 'birth.txt',
    skip: magic1,
    value: fake,
  });
  expect(plain.result.stdout.toString()).toContain(' Birth: -');
};

const tarCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'broken.tar');
  await harness.fault(tarTool, { archive: 'broken.tar', mode: 'list' }, sb, {
    code: 'EACCES',
    op: 'readFile',
    path: 'broken.tar',
  });
  await harness.put(
    root,
    'bad.tgz',
    'not gzip',
  );
  await harness.fail(
    tarTool,
    { archive: 'bad.tgz', mode: 'list' },
    sb,
    'io',
  );
};

const unsafeArchiveCase = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const unsafe: string[] = [
    '/absolute',
    'a\u0000b',
    '../up',
  ];
  await eachSequential(unsafe, async (member: string): Promise<void> => {
    await harness.fail(
      tarTool,
      {
        archive: 'guard.tar',
        input: 'x',
        member,
        mode: 'create',
      },
      sb,
      'archive',
    );
    await harness.fail(
      zipTool,
      {
        archive: 'guard.zip',
        input: 'x',
        member,
      },
      sb,
      'archive',
    );
  });
  await harness.fail(
    zipTool,
    {
      archive: 'guard.zip',
      input: 'x',
      member: '',
    },
    sb,
    'invalid',
  );
};

const tailCase = async function tailCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(
    root,
    'abort.log',
    'seed\n',
  );
  const controller: AbortController = new AbortController();
  const aborting = {
    then: (...callbacks: readonly unknown[]): void => {
      controller.abort();
      const reject: unknown = callbacks[magic1];
      if (typeof reject === 'function') {
        Reflect.apply(
          reject,
          NO_VALUE,
          [harness.errno('ENOENT')],
        );
      }
    },
  };
  harness.add({
    op: 'stat',
    path: 'abort.log',
    value: aborting,
  });
  const aborted = await runSpec(
    tailTool,
    {
      follow: true,
      intervalMs: magic50,
      paths: ['abort.log'],
      timeoutMs: magic5000,
    },
    sb,
    { signal: controller.signal },
  );
  expect(aborted.result.stdout.toString()).toBe('seed\n');
  await harness.put(
    root,
    'empty.log',
    '',
  );
  const emptyHandle = {
    close: async (): Promise<void> => {
      await Promise.resolve();
    },
    read: async (): Promise<{ buffer: Buffer; bytesRead: number }> => {
      await Promise.resolve();
      return { buffer: Buffer.alloc(magic0), bytesRead: magic0 };
    },
  };
  harness.add({
    op: 'stat',
    path: 'empty.log',
    value: { size: magic4 },
  });
  harness.add({
    op: 'open',
    path: 'empty.log',
    value: emptyHandle,
  });
  const empty = await runSpec(
    tailTool,
    {
      follow: true,
      intervalMs: magic50,
      paths: ['empty.log'],
      timeoutMs: magic100,
    },
    sb,
  );
  expect(empty.result.stdout.toString()).toBe('');
};

const SCENARIO_GROUPS: DeepReadonly<readonly (readonly [string, readonly Scenario[]])[]> = [
  [
    's-z tool fault coverage',
    [
      ['maps sed in-place read, chmod and rename failures', sedCase],
      ['maps touch lstat, create and utimes failures', touchCase],
      ['maps truncate lstat, create and truncate failures', truncateCase],
      ['maps trash directory, info and rename failures', trashCase],
      ['reads symlink targets and maps readlink failures', statSymlinkCase],
      ['renders a missing birth time as a dash', birthTimeCase],
      ['maps tar archive read and gzip failures', tarCase],
      ['rejects unsafe tar and zip stream member names', unsafeArchiveCase],
      ['skips a zero-byte follow read and checks abort before delaying', tailCase],
    ],
  ],
];

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
