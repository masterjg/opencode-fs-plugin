import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey117,
  namedKey120,
  namedKey123,
  namedKey143,
} from '../named-keys.js';
import { pathExists, runSpec } from '../helpers.js';
import {
  roundTrip,
  seed,
  setup,
  type Trip,
} from './archive-common.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { mktempTool } from '../../src/tools/mktemp.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';
import { trashTool } from '../../src/tools/trash.js';
import { zipFixtures } from './archive-zip.js';

export type { Trip };

const diffSeed = async (root: string): Promise<void> => {
  await seed(root, { alpha: 'one\n', beta: 'two\n' });
};

const diffBrief = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const brief = await runSpec(
    diffTool,
    {
      brief: true,
      left: 'alpha',
      right: 'beta',
    },
    sb,
  );
  expect(brief.result.stdout.toString()).toContain('differ');
};

const diffSame = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { same: 'one\n' });
  const same = await runSpec(
    diffTool,
    { left: 'alpha', right: 'same' },
    sb,
  );
  expect(same.result.exitCode).toBe(magic0);
};

const diffDirs = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, {
    [namedKey120]: 'same\n',
    [namedKey123]: 'x',
    [namedKey143]: 'same\n',
  });
  const dirs = await runSpec(
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    sb,
  );
  expect(dirs.result.stdout.toString()).toContain('Only in');
  await expect(runSpec(
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'alpha',
    },
    sb,
  )).resolves.toBeTruthy();
};

const localFixtures = {
  diffCompare: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
    await diffSeed(root);
    const diff = await runSpec(
      diffTool,
      { left: 'alpha', right: 'beta' },
      sb,
    );
    expect(diff.result.exitCode).toBe(magic1);
    expect(diff.result.stdout.toString()).toContain('-one');
    expect(diff.result.stdout.toString()).toContain('+two');
    await diffBrief({ root, sb });
    await diffSame({ root, sb });
    await diffDirs({ root, sb });
  },
  mktempUnique: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
    const file = await runSpec(
      mktempTool,
      { template: 'x.XXX', tmpdir: root },
      sb,
    );
    const filePath: string = file.result.stdout.toString().trim();
    expect(await pathExists(filePath)).toBe(true);
    const dir = await runSpec(
      mktempTool,
      {
        directory: true,
        suffix: '.suf',
        template: 'd.XXX',
        tmpdir: root,
      },
      sb,
    );
    const dirPath: string = dir.result.stdout.toString().trim();
    expect(dirPath.endsWith('.suf')).toBe(true);
    expect(await pathExists(dirPath)).toBe(true);
    await expect(runSpec(
      mktempTool,
      { template: 'no-x', tmpdir: root },
      sb,
    )).rejects.toMatchObject({
      code: 'invalid',
    });
  },
  roundTrip,
  setup,
  trashHome: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
    const previousHome: string | undefined = runtimeEnv().HOME;
    delete runtimeEnv().XDG_DATA_HOME;
    runtimeEnv().HOME = root;
    try {
      await seed(root, { [namedKey117]: 'x' });
      const result = await runSpec(
        trashTool,
        { paths: ['home.txt'] },
        sb,
      );
      expect(result.result.metadata).toMatchObject({ trashed: ['home.txt'] });
      expect(await pathExists(path.join(root, '.local/share/Trash/files/home.txt'))).toBe(true);
      expect(await fs.readdir(path.join(root, '.local/share/Trash/info'))).toHaveLength(magic1);
    } finally {
      if (previousHome === NO_VALUE) {
        delete runtimeEnv().HOME;
      } else {
        runtimeEnv().HOME = previousHome;
      }
    }
  },
  trashRuntimeHome: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
    delete runtimeEnv().XDG_DATA_HOME;
    delete runtimeEnv().HOME;
    await seed(root, { [namedKey117]: 'x' });
    const result = await withRuntime(
      { ...getRuntime(), homedir: (): string => root },
      async (): Promise<{ result: { metadata?: unknown } }> => await runSpec(
        trashTool,
        { paths: ['home.txt'] },
        sb,
      ),
    );
    expect(result.result.metadata).toMatchObject({ trashed: ['home.txt'] });
    expect(await pathExists(path.join(root, '.local/share/Trash/files/home.txt'))).toBe(true);
  },
  trashXdg: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
    runtimeEnv().XDG_DATA_HOME = path.join(root, 'data');
    await seed(root, { alpha: 'a', beta: 'b' });
    const result = await runSpec(
      trashTool,
      { paths: ['alpha', 'beta'] },
      sb,
    );
    expect(result.result.metadata).toMatchObject({ trashed: ['alpha', 'beta'] });
    expect(await pathExists(path.join(root, 'alpha'))).toBe(false);
    expect((await fs.readdir(path.join(root, 'data/Trash/files'))).sort()).toEqual(['alpha', 'beta']);
    expect(await fs.readdir(path.join(root, 'data/Trash/info'))).toHaveLength(magic2);
  },
};

/** Fixture helpers keyed by operation. */
export const fx = { ...localFixtures, ...zipFixtures };
