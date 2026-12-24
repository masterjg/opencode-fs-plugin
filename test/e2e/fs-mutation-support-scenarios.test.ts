import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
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
import {
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describeJsonScenarios } from './fs-mutation-support-scenario-table.js';
import { mv } from '../magic-numbers.js';
import { mvTool } from '../../src/tools/mv.js';
import { preserve } from '../../src/core/fsutil.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';

aroundEach(installMutationRuntime);

const Q1: string = `
  W3sidGl0bGUiOiJjcCBkZXN0aW5hdGlvbiBoYXJkZW5pbmciLCJuYW1lIjoib3ZlcndyaXRlcyBhIGRpZmZlcmVudCBpbm9kZSBv
  biBhbm90aGVyIGRldmljZSIsInJ1biI6MH0seyJ0aXRsZSI6ImNwIGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsIm5hbWUiOiJyZXBv
  cnRzIGV2ZXJ5IGNvcGllZCBmaWxlIGFuZCBkaXJlY3RvcnkgYXQgY29uY3VycmVuY3kgOCIsInJ1biI6MSwidGltZW91dCI6MzAw
  MDB9LHsidGl0bGUiOiJjcCBkZXN0aW5hdGlvbiBoYXJkZW5pbmciLCJuYW1lIjoiYm91bmRzIGFjdGl2ZSBjb3BpZXMgYWNyb3Nz
  IG11bHRpcGxlIGRlZXAgc291cmNlcyIsInJ1biI6Mn0seyJ0aXRsZSI6Im12IGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsIm5hbWUi
  OiJib3VuZHMgRVhERVYgZmFsbGJhY2sgY29waWVzIHdpdGggdGhlIHNoYXJlZCBsaW1pdGVyIiwicnVuIjozfSx7InRpdGxlIjoi
  cHJlc2VydmUgaGFyZGVuaW5nIiwibmFtZSI6InJlZnVzZXMgdG8gcHJlc2VydmUgbWV0YWRhdGEgdGhyb3VnaCBhIHN5bWxpbmsi
  LCJydW4iOjR9XQ==
`;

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
        range(mv('magic8')).map(async (index: number): Promise<void> => {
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
    const copyTree = concurrentCopy(mv('magic8'));
    const copied: RunSpecResult<unknown> = await copyTree(sb, copyInput);
    expect(copied.result.metadata.copied).toBe(expected);
    expect(await read(root, 'copy/d7/s7/f79')).toBe('x');
  },
  async function boundedCopies({ root, sb }): Promise<void> {
    const sources: string[] = range(mv('magic8')).map((index: number): string => `src${index}`);
    await seedDeepSources(root, sources);
    await fs.mkdir(path.join(root, 'dest'));
    resetInstrumentation(true);
    const copyInput = {
      destination: 'dest',
      recursive: true,
      sources,
    };
    const copySources = concurrentCopy(mv('magic4'));
    const result: RunSpecResult<unknown> = await copySources(sb, copyInput);
    mutationState().yield = false;
    expect(mutationState().calls).toBe(sources.length * mv('magic8'));
    expect(mutationState().max).toBeLessThanOrEqual(mv('magic4'));
    expect(mutationState().max).toBeGreaterThanOrEqual(mv('magic2'));
    expect(result.result.metadata.copied).toBe(sources.length * mv('magic11'));
  },
  async (context): Promise<void> => {
    const { root, sb } = context;
    await fs.mkdir(path.join(root, 'src/sub'), { recursive: true });
    await Promise.all(
      range(mv('magic8')).map(async (index: number): Promise<void> => {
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
      { concurrency: mv('magic4') },
    );
    mutationState().yield = false;
    expect(await pathExists(path.join(root, 'dest/sub/f7'))).toBe(true);
    expect(await pathExists(path.join(root, 'src'))).toBe(false);
    expect(mutationState().calls).toBe(mv('magic8'));
    expect(mutationState().max).toBeLessThanOrEqual(mv('magic4'));
    expect(mutationState().max).toBeGreaterThanOrEqual(mv('magic2'));
  },
  async function preserveSymlink({ root, outside }): Promise<void> {
    const victim: string = path.join(outside, 'victim');
    await seed(root, { link: { symlink: victim } });
    await fs.writeFile(victim, 'victim');
    await fs.chmod(victim, mv('magic0o640'));
    const target: string = path.join(root, 'link');
    const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(victim);
    await expect(preserve(target, stats)).rejects.toMatchObject({ code: 'invalid' });
    expect(await fs.readFile(victim, 'utf8')).toBe('victim');
    expect(await modeOf(outside, 'victim')).toBe(mv('magic0o640'));
  },
]);
