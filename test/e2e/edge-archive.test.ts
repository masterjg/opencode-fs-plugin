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
import {
  namedKey104,
  namedKey106,
  namedKey111,
  namedKey98,
} from '../named-keys.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { defineJsonSuite } from './edge-suite.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { tarTool } from '../../src/tools/tar.js';

const archiveVerboseHook: Hook = async ({ root, sb }): Promise<void> => {
  await seed(root, {
    ...{ [namedKey104]: { symlink: 'sub/a' } },
    ...{ [namedKey106]: 'a', [namedKey111]: 'x' },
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
  await seed(root, { [namedKey98]: 'a', [namedKey104]: { symlink: 'a' } });
  await runnerFor(zipTool)(sb, { archive: 'a.zip', paths: ['dir'] });
};

const checkTarExtract: CheckFn = async (result, { root, sb }): Promise<void> => {
  expect(stdoutOf(result)).not.toContain('skip.log');
  await fs.mkdir(path.join(root, 'out'));
  const extract = { ...{ archive: 'a.tar', directory: 'out' }, ...{ mode: 'extract', stripComponents: mv('magic1') } };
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
const Q1: string = `
{"title":"archive edge cases","cases":[{"input":{"archive":"a.tar","mode":"list"},"name":"covers tar \
verbose, exclude, strip and symlinks","tool":"tar","expect":{"before":{"$before":0},\
"check":{"$check":0}}},{"input":{"archive":"link.tar","mode":"extract"},"name":"rejects tar path \
traversal and symlink escapes","tool":"tar","expect":{"error":"archive","before":{"$before":1}}},\
{"input":{"archive":"a.zip","mode":"list"},"name":"covers zip symlinks and lazy list extraction",\
"tool":"unzip","expect":{"before":{"$before":2},"check":{"$check":1},"stdoutContains":"dir/link"}}]}
`;
defineJsonSuite(Q1, {
  ...{ before: [...[archiveVerboseHook, archiveUnsafeHook], archiveZipHook] },
  ...{ check: [checkTarExtract, checkZipExtract], setup },
});
