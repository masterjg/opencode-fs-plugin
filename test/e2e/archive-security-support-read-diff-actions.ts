import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';

const localDiffSymlink = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    outsideFile,
    sb,
  } = fixture;
  await fs.writeFile(path.join(root, 'local'), 'local\n');
  await fs.symlink(outsideFile, path.join(root, 'secret'));
  support.external(await support.deniedRun(
    diffTool,
    { left: 'secret', right: 'local' },
    sb,
  ), outside);
};

const recursiveDiffSymlink = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    outsideFile,
    sb,
  } = fixture;
  await fs.mkdir(path.join(root, 'left'));
  await fs.mkdir(path.join(root, 'right'));
  await fs.symlink(outsideFile, path.join(root, 'left/secret'));
  await fs.writeFile(path.join(root, 'right/secret'), 'different\n');
  support.external(
    await support.deniedRun(
      diffTool,
      {
        left: 'left',
        recursive: true,
        right: 'right',
      },
      sb,
    ),
    outside,
  );
  await support.file(outsideFile, 'outside-original');
};

const internalDiffSymlink = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    sb,
  } = fixture;
  await fs.writeFile(path.join(root, 'target'), 'same\n');
  await fs.rm(path.join(root, 'left/secret'));
  await fs.symlink(path.join(root, 'target'), path.join(root, 'left/secret'));
  await fs.writeFile(path.join(root, 'right/secret'), 'same\n');
  const allowed = await support.run(
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    sb,
  );
  expect(allowed.result?.exitCode).toBe(magic0);
};

/** Tests gating diff on resolved file symlinks and recursive children. */
export const diffSymlinkTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await localDiffSymlink(fixture);
  await recursiveDiffSymlink(fixture);
  await internalDiffSymlink(fixture);
};
