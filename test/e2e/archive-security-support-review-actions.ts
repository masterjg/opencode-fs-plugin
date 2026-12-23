import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { runGated } from '../gated.js';
import { tarTool } from '../../src/tools/tar.js';

const nestedCpioNames = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.mkdir(path.join(root, 'dir/sub'), { recursive: true });
  await fs.writeFile(path.join(root, 'dir/sub/file'), 'nested');
  expect(await support.cpioNames(
    sb,
    'nested.cpio',
    ['dir/sub'],
  )).toBe('dir/sub\ndir/sub/file\n');
  await support.run(
    cpioTool,
    {
      archive: 'nested.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, 'out/dir/sub/file'), 'nested');
};

const externalCpioNames = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    sb,
    outsideFile,
  } = fixture;
  expect(await support.cpioNames(
    sb,
    'external.cpio',
    [outsideFile],
  )).toBe('target.txt\n');
  await support.run(
    cpioTool,
    {
      archive: 'external.cpio',
      directory: 'external-out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, 'external-out/target.txt'), 'outside-original');
  expect(
    await support.cpioNames(
      sb,
      'unsafe.cpio',
      [path.relative(root, outsideFile)],
    ),
  ).toBe('target.txt\n');
};

/** Tests cpio name emission for nested and external sources. */
export const cpioNamesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await nestedCpioNames(fixture);
  await externalCpioNames(fixture);
};

const seedListArchives = async (root: string, sb: DeepReadonly<support.Fixture['sb']>): Promise<void> => {
  await fs.writeFile(path.join(root, 'a'), 'a');
  await fs.writeFile(path.join(root, 'b'), 'b');
  await support.run(
    tarTool,
    {
      archive: 'list.tar',
      mode: 'create',
      paths: ['a', 'b'],
    },
    sb,
  );
  await support.run(
    zipTool,
    { archive: 'list.zip', paths: ['a', 'b'] },
    sb,
  );
};

const preAbortedTarListTest = async (
  fixture: DeepReadonly<support.Fixture>,
  preAborted: DeepReadonly<AbortController>,
): Promise<void> => {
  await support.interrupted(
    tarTool,
    { archive: 'list.tar', mode: 'list' },
    fixture.sb,
    preAborted.signal,
  );
};

const midListAbortTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { sb } = fixture;
  let checks: number = magic0;
  const midAbort = function midAbort(): boolean {
    checks += magic1;
    return checks > magic1;
  };
  const controller: AbortController = new AbortController();
  Object.defineProperty(
    controller.signal,
    'aborted',
    { configurable: true, get: midAbort },
  );
  const midList = await runGated(tarTool, { archive: 'list.tar', mode: 'list' }, sb, NO_VALUE, {
    signal: controller.signal,
  });
  expect(midList.error).toMatchObject({ code: 'interrupted' });
};

const preAbortedUnzipListTest = async (
  fixture: DeepReadonly<support.Fixture>,
  preAborted: DeepReadonly<AbortController>,
): Promise<void> => {
  await support.interrupted(
    unzipTool,
    { archive: 'list.zip', mode: 'list' },
    fixture.sb,
    preAborted.signal,
  );
};

const diffAndPipeAbortTest = async (
  fixture: DeepReadonly<support.Fixture>,
  preAborted: DeepReadonly<AbortController>,
): Promise<void> => {
  const { root, sb } = fixture;
  await Promise.all([fs.mkdir(path.join(root, 'left')), fs.mkdir(path.join(root, 'right'))]);
  await fs.writeFile(path.join(root, 'left/f'), 'x');
  await fs.writeFile(path.join(root, 'right/f'), 'x');
  await support.interrupted(
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    sb,
    preAborted.signal,
  );
  await support.interrupted(
    pipeTool,
    {
      input: 'x\n',
      output: 'pipe-out',
      stages: [{ tool: 'rev' }],
    },
    sb,
    preAborted.signal,
  );
  await support.missing(path.join(root, 'pipe-out'));
};

/** Tests aborting archive list collection, diff planning, and pipe stages. */
export const abortArchiveTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await seedListArchives(fixture.root, fixture.sb);
  const preAborted: AbortController = new AbortController();
  preAborted.abort();
  await preAbortedTarListTest(fixture, preAborted);
  await midListAbortTest(fixture);
  await preAbortedUnzipListTest(fixture, preAborted);
  await diffAndPipeAbortTest(fixture, preAborted);
};
