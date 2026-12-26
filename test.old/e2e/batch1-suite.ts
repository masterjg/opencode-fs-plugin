import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AnySpec, CaseContext } from '../cases.js';
import {
  type BeforeHook,
  defineCaseSuite,
  type SetupHook,
  type SuiteContext,
} from '../case-builder.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { Sandbox } from '../../src/core/sandbox.js';

type SeedFiles = DeepReadonly<Readonly<Record<string, string | Buffer>>>;
type SandboxRunner = (sb: DeepReadonly<Sandbox>, request: unknown) => Promise<RunSpecResult<never>>;

/** Creates a sandbox setup function for one prefix. */
export const sandboxSetup = function sandboxSetup(prefix: string): () => Promise<CaseContext> {
  return async (): Promise<CaseContext> => await makeSandbox(prefix);
};

/** Registers one decoded JSON suite with its hooks. */
export const defineBatchSuite = (data: unknown, context: SetupHook | SuiteContext): void => {
  defineCaseSuite(data, context);
};

/** Builds a before hook that writes fixture files below the sandbox root. */
export const writeHook = (files: SeedFiles): BeforeHook => {
  const entries: readonly [string, string | Buffer][] = Object.entries(files);
  return async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await eachSequential(entries, async ([name, content]): Promise<void> => {
      await fs.writeFile(path.join(root, name), content);
    });
  };
};

type FixtureFile<T = BeforeHook> = (name: string, content: DeepReadonly<string | Buffer>) => T;

/** Builds a before hook that writes one fixture file. */
export const fileHook: FixtureFile = (name, content) => writeHook({ [name]: content });

/** Repeats one before hook for several independent cases. */
export const repeatHooks = function repeatHooks(hook: BeforeHook, count: number): readonly BeforeHook[] {
  return Array.from({ length: count }, (): BeforeHook => hook);
};

/** Adapts a root-taking seeder into a before hook. */
export const rootHook = function rootHook(seed: (root: string) => Promise<void>): BeforeHook {
  return async ({ root }): Promise<void> => await seed(root);
};

/** Builds a two-argument sandbox runner for one tool spec. */
export const runnerFor = function runnerFor(spec: AnySpec): SandboxRunner {
  return async (sb, request): Promise<RunSpecResult<never>> => await runSpec(
    spec,
    request,
    sb,
  );
};

type SymlinkCheck = (target: string) => Promise<void>;

/** Asserts that one path is a symbolic link. */
export const expectSymlink: SymlinkCheck = async target => {
  const stats: Awaited<ReturnType<typeof fs.lstat>> = await fs.lstat(target);
  expect(stats.isSymbolicLink()).toBe(true);
};
