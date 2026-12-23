import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { magic0, magic0o040755 } from '../magic-numbers.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { runGated } from '../gated.js';
import { tarTool } from '../../src/tools/tar.js';

/** Tests safe tar member names for traversing and external sources. */
export const safeNamesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await fs.mkdir(path.join(fixture.root, 'base'));
  await fs.mkdir(path.join(fixture.root, 'outside'));
  await fs.writeFile(path.join(fixture.root, 'outside/file'), 'x');
  expect(await support.tarMembers(
    fixture.sb,
    'escape.tar',
    ['../outside/file'],
    'base',
  )).toEqual(['file']);
  expect(await support.tarMembers(
    fixture.sb,
    'external.tar',
    [fixture.outsideFile],
    NO_VALUE,
  )).toEqual([
    'target.txt',
  ]);
  const names: string[] = await support.tarMembers(
    fixture.sb,
    'self.tar',
    [fixture.root],
    '.',
  );
  expect(names[magic0]).toBe(path.basename(fixture.root));
  expect(names).toContain(`${path.basename(fixture.root)}/outside/file`);
};

/** Tests tar exclusion and bounded traversal order. */
export const exclusionTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.mkdir(path.join(root, 'dir/skip'), { recursive: true });
  await fs.writeFile(path.join(root, 'dir/a.txt'), 'a');
  await fs.writeFile(path.join(root, 'dir/skip/b.txt'), 'b');
  await fs.writeFile(path.join(root, 'dir/z.txt'), 'z');
  await support.run(
    tarTool,
    {
      archive: 'tree.tar',
      exclude: ['skip'],
      mode: 'create',
      paths: ['dir'],
    },
    sb,
  );
  const output: string
    = (await runGated(
      tarTool,
      { archive: 'tree.tar', mode: 'list' },
      sb,
    )).result?.stdout.toString() ?? '';
  expect(output).toContain('dir/a.txt');
  expect(output).toContain('dir/z.txt');
  expect(output).not.toContain('skip');
};

const prepareDirMember = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
  } = fixture;
  await support.writeArchive(
    root,
    'dir.cpio',
    support.encodeCpio([
      {
        directory: true,
        mode: magic0o040755,
        name: 'dir',
      },
    ]),
  );
  await support.trap(
    root,
    outside,
    'dir',
  );
};

const verifyDirMember = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  const run = await support.run(
    cpioTool,
    {
      archive: 'dir.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
    'archive',
  );
  support.noRequest(run, 'out/dir');
  await support.file(path.join(outside, 'target.txt'), 'outside-original');
  await support.link(path.join(root, 'out/dir'));
};

/** Tests refusing a directory member final symlink when external is allowed. */
export const dirMemberTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await prepareDirMember(fixture);
  await verifyDirMember(fixture);
};
