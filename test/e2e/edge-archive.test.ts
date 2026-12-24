import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CheckFn,
  failer,
  type Hook,
  runnerFor,
  seed,
  setup,
  stdoutOf,
  tarBytes,
} from './edge-support.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { defineFixtureSuite } from './edge-suite.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';
import { tarTool } from '../../src/tools/tar.js';
import { withProperty } from '../values.js';

const archiveVerboseHook: Hook = async ({ root, sb }): Promise<void> => {
  await seed(root, {
    ...{ ...withProperty('dir/link', { symlink: 'sub/a' }) },
    ...{ ...withProperty('dir/sub/a', 'a'), ...withProperty('dir/sub/skip.log', 'x') },
  });
  const createTar = {
    archive: 'a.tar',
    ...{ exclude: ['*.log'], mode: 'create' },
    ...{ paths: ['dir'], verbose: true },
  };
  const listing: string = stdoutOf(await runnerFor(tarTool)(sb, createTar));
  expect(listing).toContain('dir/sub/a');
};

const archiveUnsafeHook: Hook = async function archiveUnsafeHook({ root, sb }): Promise<void> {
  const evil: Buffer = await tarBytes([[{ name: '../evil' }, 'x']]);
  const link: Buffer = await tarBytes([[{ ...{ linkname: '/etc/passwd', name: 'link' }, type: 'symlink' }]]);
  await Promise.all([
    fs.writeFile(path.join(root, 'evil.tar'), evil),
    fs.writeFile(path.join(root, 'link.tar'), link),
  ]);
  const failArchive = failer(sb, 'archive');
  await failArchive(tarTool, { archive: 'evil.tar', mode: 'extract' });
};

const archiveZipHook: Hook = async ({ root, sb }): Promise<void> => {
  await seed(root, { ...withProperty('dir/a', 'a'), ...withProperty('dir/link', { symlink: 'a' }) });
  await runnerFor(zipTool)(sb, { archive: 'a.zip', paths: ['dir'] });
};

const checkTarExtract: CheckFn = async (result, { root, sb }): Promise<void> => {
  expect(stdoutOf(result)).not.toContain('skip.log');
  await fs.mkdir(path.join(root, 'out'));
  const extract = { ...{ archive: 'a.tar', directory: 'out' }, ...{ mode: 'extract', stripComponents: ONE } };
  await runnerFor(tarTool)(sb, extract);
  expect(await pathExists(path.join(root, 'out/sub/a'))).toBe(true);
  expect((await fs.lstat(path.join(root, 'out/link'))).isSymbolicLink()).toBe(true);
};

const checkZipExtract: CheckFn = async (result, context): Promise<void> => {
  const { root, sb } = context;
  expect(result).toBeDefined();
  await fs.mkdir(path.join(root, 'out'));
  await runnerFor(unzipTool)(sb, { archive: 'a.zip', directory: 'out' });
  expect((await fs.lstat(path.join(root, 'out/dir/link'))).isSymbolicLink()).toBe(true);
  await fs.writeFile(path.join(root, 'bad.zip'), 'not zip');
  await expect(runnerFor(unzipTool)(sb, { archive: 'bad.zip', mode: 'list' })).rejects.toBeTruthy();
};

/** Archive table. */
const Q1: unknown = fixtureSuite('archive edge cases', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: { archive: 'a.tar', mode: 'list' },
    name: 'covers tar verbose, exclude, strip and symlinks',
    tool: 'tar',
  },
  {
    expect: stateExpect({ before: ONE, error: 'archive' }),
    input: { archive: 'link.tar', mode: 'extract' },
    name: 'rejects tar path traversal and symlink escapes',
    tool: 'tar',
  },
  {
    expect: stateExpect({
      before: TWO,
      check: ONE,
      stdoutContains: 'dir/link',
    }),
    input: { archive: 'a.zip', mode: 'list' },
    name: 'covers zip symlinks and lazy list extraction',
    tool: 'unzip',
  },
]);
defineFixtureSuite(Q1, {
  ...{ before: [...[archiveVerboseHook, archiveUnsafeHook], archiveZipHook] },
  ...{ check: [checkTarExtract, checkZipExtract], setup },
});
