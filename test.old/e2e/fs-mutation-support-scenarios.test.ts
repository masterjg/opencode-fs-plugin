import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  EIGHT,
  ELEVEN,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  installMutationRuntime,
  mutationState,
  resetInstrumentation,
} from './fs-mutation-support-runtime.js';
import {
  makeSyntheticTree,
  modeOf,
  range,
  read,
  seed,
} from './fs-mutation-support-fixtures.js';
import { NUMBER_30000, NUMBER_416 } from '../numbers.js';
import {
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describeJsonScenarios } from './fs-mutation-support-scenario-table.js';
import { mvTool } from '../../src/tools/mv.js';
import { preserve } from '../../src/core/fsutil.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';

aroundEach(installMutationRuntime);

const Q1: unknown = [
  {
    name: 'overwrites a different inode on another device',
    run: ZERO,
    title: 'cp destination hardening',
  },
  {
    name: 'reports every copied file and directory at concurrency 8',
    run: ONE,
    timeout: NUMBER_30000,
    title: 'cp destination hardening',
  },
  {
    name: 'bounds active copies across multiple deep sources',
    run: TWO,
    title: 'cp destination hardening',
  },
  {
    name: 'bounds EXDEV fallback copies with the shared limiter',
    run: THREE,
    title: 'mv destination hardening',
  },
  {
    name: 'refuses to preserve metadata through a symlink',
    run: FOUR,
    title: 'preserve hardening',
  },
];

/** Builds deep source trees for concurrency bounds checks. */
const seedDeepSources = async function seedDeepSources(root: string, sources: readonly string[]): Promise<void> {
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
        range(EIGHT).map(async (index: number): Promise<void> => {
          await fs.writeFile(path.join(deep, `f${index}`), 'x');
        }),
      );
    }),
  );
};

type CopyRunner = (sb: DeepReadonly<Sandbox>, input: unknown) => Promise<RunSpecResult<unknown>>;

/** Builds a sandbox-bound cp runner with one concurrency option. */
const concurrentCopy = (concurrency: number): CopyRunner => {
  const run: CopyRunner = async function run(
    sb: DeepReadonly<Sandbox>,
    input: unknown,
  ): Promise<RunSpecResult<unknown>> {
    const request: Promise<RunSpecResult<unknown>> = runSpec(
      cpTool,
      input,
      sb,
      { concurrency },
    );
    return await request;
  };
  return run;
};
describeJsonScenarios(Q1, [
  async (context): Promise<void> => {
    const { root, sb } = context;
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
  async ({ root, sb }): Promise<void> => {
    const expected: number = await makeSyntheticTree(root);
    const copyInput = { ...{ destination: 'copy', recursive: true }, ...{ sources: ['tree'] } };
    const copyTree = concurrentCopy(EIGHT);
    const copied: RunSpecResult<unknown> = await copyTree(sb, copyInput);
    expect(copied.result.metadata.copied).toBe(expected);
    expect(await read(root, 'copy/d7/s7/f79')).toBe('x');
  },
  async function boundedCopies({ root, sb }): Promise<void> {
    const sources: string[] = range(EIGHT).map((index: number): string => `src${index}`);
    await seedDeepSources(root, sources);
    await fs.mkdir(path.join(root, 'dest'));
    resetInstrumentation(true);
    const copyInput = {
      destination: 'dest',
      recursive: true,
      sources,
    };
    const copySources = concurrentCopy(FOUR);
    const result: RunSpecResult<unknown> = await copySources(sb, copyInput);
    mutationState().yield = false;
    expect(mutationState().calls).toBe(sources.length * EIGHT);
    expect(mutationState().max).toBeLessThanOrEqual(FOUR);
    expect(mutationState().max).toBeGreaterThanOrEqual(TWO);
    expect(result.result.metadata.copied).toBe(sources.length * ELEVEN);
  },
  async (context): Promise<void> => {
    const { root, sb } = context;
    await fs.mkdir(path.join(root, 'src/sub'), { recursive: true });
    await Promise.all(
      range(EIGHT).map(async (index: number): Promise<void> => {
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
      { concurrency: FOUR },
    );
    mutationState().yield = false;
    expect(await pathExists(path.join(root, 'dest/sub/f7'))).toBe(true);
    expect(await pathExists(path.join(root, 'src'))).toBe(false);
    expect(mutationState().calls).toBe(EIGHT);
    expect(mutationState().max).toBeLessThanOrEqual(FOUR);
    expect(mutationState().max).toBeGreaterThanOrEqual(TWO);
  },
  async function preserveSymlink({ root, outside }): Promise<void> {
    const victim: string = path.join(outside, 'victim');
    await seed(root, { link: { symlink: victim } });
    await fs.writeFile(victim, 'victim');
    await fs.chmod(victim, NUMBER_416);
    const target: string = path.join(root, 'link');
    const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(victim);
    await expect(preserve(target, stats)).rejects.toMatchObject({ code: 'invalid' });
    expect(await fs.readFile(victim, 'utf8')).toBe('victim');
    expect(await modeOf(outside, 'victim')).toBe(NUMBER_416);
  },
]);
