import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  installMutationRuntime,
  mutationState,
  resetInstrumentation,
} from './fs-mutation-support-runtime.js';
import {
  magic0o640,
  magic11,
  magic2,
  magic30000,
  magic4,
  magic8,
} from '../magic-numbers.js';
import {
  makeSyntheticTree,
  modeOf,
  range,
  read,
  seed,
} from './fs-mutation-support-fixtures.js';
import {
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { cpTool } from '../../src/tools/cp.js';
import { describeScenarios } from './fs-mutation-support-tables.js';
import { mvTool } from '../../src/tools/mv.js';
import { preserve } from '../../src/core/fsutil.js';
import { runtimeRoots } from '../setup-runtime.js';

aroundEach(installMutationRuntime);

const seedDeepSources = async (root: string, sources: readonly string[]): Promise<void> => {
  await Promise.all(
    sources.map(async (name: string): Promise<void> => {
      const deep: string = path.join(
        root,
        name,
        'one',
        'two',
      );
      await fs.mkdir(deep, { recursive: true });
      await Promise.all(
        range(magic8).map(async (index: number): Promise<void> => {
          await fs.writeFile(path.join(deep, `f${index}`), 'x');
        }),
      );
    }),
  );
};

describeScenarios([
  [
    'cp destination hardening',
    'overwrites a different inode on another device',
    async ({ root, sb }): Promise<void> => {
      const shm: string = await fs.mkdtemp('/dev/shm/fs-plugin-test-');
      runtimeRoots().push(shm);
      const destination: string = path.join(shm, 'dest');
      await seed(root, { src: 'new' });
      await fs.writeFile(destination, 'old');
      await runSpec(
        cpTool,
        { destination, sources: ['src'] },
        sb,
      );
      expect(await fs.readFile(destination, 'utf8')).toBe('new');
    },
  ],
  [
    'cp destination hardening',
    'reports every copied file and directory at concurrency 8',
    async ({ root, sb }): Promise<void> => {
      const expected: number = await makeSyntheticTree(root);
      const copied: RunSpecResult<unknown> = await runSpec(
        cpTool,
        {
          destination: 'copy',
          recursive: true,
          sources: ['tree'],
        },
        sb,
        { concurrency: magic8 },
      );
      expect(copied.result.metadata.copied).toBe(expected);
      expect(await read(root, 'copy/d7/s7/f79')).toBe('x');
    },
    magic30000,
  ],
  [
    'cp destination hardening',
    'bounds active copies across multiple deep sources',
    async ({ root, sb }): Promise<void> => {
      const sources: string[] = range(magic8).map((index: number): string => `src${index}`);
      await seedDeepSources(root, sources);
      await fs.mkdir(path.join(root, 'dest'));
      resetInstrumentation(true);
      const result: RunSpecResult<unknown> = await runSpec(
        cpTool,
        {
          destination: 'dest',
          recursive: true,
          sources,
        },
        sb,
        { concurrency: magic4 },
      );
      mutationState().yield = false;
      expect(mutationState().calls).toBe(sources.length * magic8);
      expect(mutationState().max).toBeLessThanOrEqual(magic4);
      expect(mutationState().max).toBeGreaterThanOrEqual(magic2);
      expect(result.result.metadata.copied).toBe(sources.length * magic11);
    },
  ],
  [
    'mv destination hardening',
    'bounds EXDEV fallback copies with the shared limiter',
    async ({ root, sb }): Promise<void> => {
      await fs.mkdir(path.join(root, 'src/sub'), { recursive: true });
      await Promise.all(
        range(magic8).map(async (index: number): Promise<void> => {
          await fs.writeFile(path.join(
            root,
            'src/sub',
            `f${index}`,
          ), 'x');
        }),
      );
      mutationState().renameError = true;
      resetInstrumentation(true);
      await runSpec(
        mvTool,
        { destination: 'dest', sources: ['src'] },
        sb,
        { concurrency: magic4 },
      );
      mutationState().yield = false;
      expect(await pathExists(path.join(root, 'dest/sub/f7'))).toBe(true);
      expect(await pathExists(path.join(root, 'src'))).toBe(false);
      expect(mutationState().calls).toBe(magic8);
      expect(mutationState().max).toBeLessThanOrEqual(magic4);
      expect(mutationState().max).toBeGreaterThanOrEqual(magic2);
    },
  ],
  [
    'preserve hardening',
    'refuses to preserve metadata through a symlink',
    async ({ root, outside }): Promise<void> => {
      const victim: string = path.join(outside, 'victim');
      await seed(root, { link: { symlink: victim } });
      await fs.writeFile(victim, 'victim');
      await fs.chmod(victim, magic0o640);
      await expect(preserve(path.join(root, 'link'), await fs.stat(victim))).rejects.toMatchObject({ code: 'invalid' });
      expect(await fs.readFile(victim, 'utf8')).toBe('victim');
      expect(await modeOf(outside, 'victim')).toBe(magic0o640);
    },
  ],
]);
