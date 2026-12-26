import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { pathExists, type RunSpecResult } from '../helpers.js';
import {
  rejectCall,
  roundTrip,
  runCall,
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
import { withProperty } from '../values.js';
import { zipFixtures } from './archive-zip.js';

export type { Trip };

type Context = DeepReadonly<CaseContext>;
type Body = (fixture: Context) => Promise<void>;

const diffSeed = async (root: string): Promise<void> => {
  await seed({ files: { alpha: 'one\n', beta: 'two\n' }, root });
};

const diffBrief: Body = async fixture => {
  const input = {
    brief: true,
    left: 'alpha',
    right: 'beta',
  };
  const brief = await runCall(fixture.sb, [diffTool, input]);
  const output: string = brief.result.stdout.toString();
  expect(output).toContain('differ');
};

const seedSame = async (root: string): Promise<void> => {
  await seed({ files: { same: 'one\n' }, root });
};

const diffSame: (fixture: Context, retries?: number) => Promise<void> = async fixture => {
  await seedSame(fixture.root);
  const same = await runCall(fixture.sb, [diffTool, { left: 'alpha', right: 'same' }]);
  const exit: number | undefined = same.result.exitCode;
  expect(exit).toBe(ZERO);
};

const recursiveDiff = function recursiveDiff(right: string): Readonly<Record<string, unknown>> {
  return {
    left: 'left',
    recursive: true,
    right,
  };
};

const diffDirs: Body = async fixture => {
  await seed({
    files: {
      ...{ ...withProperty('left/same', 'same\n'), ...withProperty('left/x', 'x') },
      ...{ ...withProperty('right/same', 'same\n') },
    },
    root: fixture.root,
  });
  const dirs = await runCall(fixture.sb, [diffTool, recursiveDiff('right')]);
  expect(dirs.result.stdout.toString()).toContain('Only in');
  await runCall(fixture.sb, [diffTool, recursiveDiff('alpha')]);
};

const expectTrashedHome = async (root: string, outcome: DeepReadonly<RunSpecResult<unknown>>): Promise<void> => {
  expect(outcome.result.metadata).toMatchObject({ trashed: ['home.txt'] });
  expect(await pathExists(path.join(root, '.local/share/Trash/files/home.txt'))).toBe(true);
};

const localFixtures = {
  diffCompare: async (context: Context): Promise<void> => {
    const { root, sb }: CaseContext = context;
    await diffSeed(root);
    const diff = await runCall(sb, [diffTool, { left: 'alpha', right: 'beta' }]);
    expect(diff.result.exitCode).toBe(ONE);
    expect(diff.result.stdout.toString()).toContain('-one');
    expect(diff.result.stdout.toString()).toContain('+two');
    await diffBrief(context);
    await diffSame(context);
    await diffDirs(context);
  },
  mktempUnique: async (fixture: Context): Promise<void> => {
    const file = await runCall(fixture.sb, [mktempTool, { template: 'x.XXX', tmpdir: fixture.root }]);
    const filePath: string = file.result.stdout.toString().trim();
    expect(await pathExists(filePath)).toBe(true);
    const dirInput = {
      directory: true,
      suffix: '.suf',
      template: 'd.XXX',
      tmpdir: fixture.root,
    };
    const dir = await runCall(fixture.sb, [mktempTool, dirInput]);
    const dirPath: string = dir.result.stdout.toString().trim();
    expect(dirPath.endsWith('.suf')).toBe(true);
    expect(await pathExists(dirPath)).toBe(true);
    await rejectCall(fixture.sb, {
      call: [mktempTool, { template: 'no-x', tmpdir: fixture.root }],
      code: 'invalid',
    });
  },
  roundTrip,
  setup,
  trashHome: async (fixture: Context): Promise<void> => {
    const previousHome: string | undefined = runtimeEnv().HOME;
    delete runtimeEnv().XDG_DATA_HOME;
    runtimeEnv().HOME = fixture.root;
    try {
      await seed({ files: { ...withProperty('home.txt', 'x') }, root: fixture.root });
      const result = await runCall(fixture.sb, [trashTool, { paths: ['home.txt'] }]);
      await expectTrashedHome(fixture.root, result);
      expect(await fs.readdir(path.join(fixture.root, '.local/share/Trash/info'))).toHaveLength(ONE);
    } finally {
      if (previousHome === NO_VALUE) {
        delete runtimeEnv().HOME;
      } else {
        runtimeEnv().HOME = previousHome;
      }
    }
  },
  trashRuntimeHome: async (fixture: Context): Promise<void> => {
    delete runtimeEnv().XDG_DATA_HOME;
    delete runtimeEnv().HOME;
    await seed({ files: { ...withProperty('home.txt', 'x') }, root: fixture.root });
    const result = await withRuntime(
      { ...getRuntime(), homedir: (): string => fixture.root },
      async (): Promise<RunSpecResult<unknown>> => await runCall(fixture.sb, [trashTool, { paths: ['home.txt'] }]),
    );
    await expectTrashedHome(fixture.root, result);
  },
  trashXdg: async (fixture: Context): Promise<void> => {
    runtimeEnv().XDG_DATA_HOME = path.join(fixture.root, 'data');
    await seed({ files: { alpha: 'a', beta: 'b' }, root: fixture.root });
    const result = await runCall(fixture.sb, [trashTool, { paths: ['alpha', 'beta'] }]);
    expect(result.result.metadata).toMatchObject({ trashed: ['alpha', 'beta'] });
    expect(await pathExists(path.join(fixture.root, 'alpha'))).toBe(false);
    expect((await fs.readdir(path.join(fixture.root, 'data/Trash/files'))).sort()).toEqual(['alpha', 'beta']);
    expect(await fs.readdir(path.join(fixture.root, 'data/Trash/info'))).toHaveLength(TWO);
  },
};

/** Fixture helpers keyed by operation. */
export const fx = { ...localFixtures, ...zipFixtures };
