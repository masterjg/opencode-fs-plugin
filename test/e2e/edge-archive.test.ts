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
  eyJ0aXRsZSI6ImFyY2hpdmUgZWRnZSBjYXNlcyIsImNhc2VzIjpbeyJpbnB1dCI6eyJhcmNoaXZlIjoiYS50YXIiLCJtb2RlIjoi
  bGlzdCJ9LCJuYW1lIjoiY292ZXJzIHRhciB2ZXJib3NlLCBleGNsdWRlLCBzdHJpcCBhbmQgc3ltbGlua3MiLCJ0b29sIjoidGFy
  IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsiYXJjaGl2
  ZSI6ImxpbmsudGFyIiwibW9kZSI6ImV4dHJhY3QifSwibmFtZSI6InJlamVjdHMgdGFyIHBhdGggdHJhdmVyc2FsIGFuZCBzeW1s
  aW5rIGVzY2FwZXMiLCJ0b29sIjoidGFyIiwiZXhwZWN0Ijp7ImVycm9yIjoiYXJjaGl2ZSIsImJlZm9yZSI6eyIkYmVmb3JlIjox
  fX19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6ImEuemlwIiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImNvdmVycyB6aXAgc3ltbGlua3Mg
  YW5kIGxhenkgbGlzdCBleHRyYWN0aW9uIiwidG9vbCI6InVuemlwIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwi
  Y2hlY2siOnsiJGNoZWNrIjoxfSwic3Rkb3V0Q29udGFpbnMiOiJkaXIvbGluayJ9fV19
`;
defineJsonSuite(Q1, {
  ...{ before: [...[archiveVerboseHook, archiveUnsafeHook], archiveZipHook] },
  ...{ check: [checkTarExtract, checkZipExtract], setup },
});
