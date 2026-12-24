import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  type CopyOptions,
  copyTree,
  walkAll,
  type WalkEntry,
  type WalkOptions,
} from '../../src/core/fsutil.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { FsError } from '../../src/core/errors.js';
import { makeRoot } from '../helpers.js';
import { mv } from '../magic-numbers.js';
import { runtimeRoots } from '../setup-runtime.js';

/** Copy options that limit the copy to one concurrent operation. */
export const COPY_ONE: DeepReadonly<CopyOptions> = { concurrency: mv('magic1') };

/** One tool invocation used by the fixture helpers. */
export type Case = readonly [name: string, run: (root: string) => Promise<void>];

/** One named group of cases. */
export type Group = Readonly<{ cases: readonly Case[]; name: string }>;

type WalkExpectation = readonly [
  WalkOptions,
  readonly string[],
  readonly string[],
];

/** Runs an executable and captures its output. */
export const execFileAsync = async (
  file: string,
  args: readonly string[],
): Promise<{ stderr: string; stdout: string }> => {
  const deferred: PromiseWithResolvers<{ stderr: string; stdout: string }>
    = Promise.withResolvers<{ stderr: string; stdout: string }>();
  execFile(file, [...args], (error: unknown, stdout: string, stderr: string): void => {
    if (error === null) {
      deferred.resolve({ stderr, stdout });
    } else {
      deferred.reject(errorOf(error));
    }
  });
  return await deferred.promise;
};

/** Builds one named case row. */
export const caseRow = (name: string, run: (root: string) => Promise<void>): Case => [name, run];

/** Narrows case rows to the shared case shape. */
export const caseRows = (rows: readonly Case[]): readonly Case[] => rows;

/** Creates a file tree below a root from relative path to contents. */
export const seed = async (root: string, entries: Readonly<Record<string, string>>): Promise<void> => {
  await Promise.all(
    Object.entries(entries).map(async ([relative, contents]: readonly [string, string]): Promise<void> => {
      const target: string = path.join(root, relative);
      const parent: string = path.dirname(target);
      await fs.mkdir(parent, { recursive: true });
      await fs.writeFile(target, contents);
    }),
  );
};

/** Creates a symbolic link below a root. */
const makeLink = async (root: string, relative: string, target: string): Promise<void> => {
  await fs.symlink(target, path.join(root, relative));
};

type RelativeLink = (relative: string, target: string) => Promise<void>;

/** Builds a helper that creates symlinks below one root. */
export const linkFor = function linkFor(root: string): RelativeLink {
  return async (relative: string, target: string): Promise<void> => {
    await makeLink(
      root,
      relative,
      target,
    );
  };
};

/** Creates one listening unix socket and runs one check against its path. */
export const withSocket = async function withSocket(
  root: string,
  run: (pathName: string) => Promise<void>,
): Promise<void> {
  const socketPath: string = path.join(root, 'sock');
  const server: net.Server = net.createServer();
  const listening: Promise<void> = new Promise((resolve: () => void): void => {
    server.listen(socketPath, resolve);
  });
  await listening;
  try {
    await run(socketPath);
  } finally {
    const closed: Promise<void> = new Promise((resolve: () => void): void => {
      server.close((): void => resolve());
    });
    await closed;
  }
};

/** Returns the entry names of a walk. */
export const names = async (root: string, options: DeepReadonly<WalkOptions> = {}): Promise<string[]> => {
  const entries: readonly WalkEntry[] = await walkAll(root, options);
  return entries.map((entry: DeepReadonly<WalkEntry>): string => entry.name);
};

/** Walks hidden entries recursively at a chosen concurrency. */
export const hiddenEntries = async (root: string, concurrency: number): Promise<WalkEntry[]> => {
  const entries: readonly WalkEntry[] = await walkAll(root, {
    ...{ concurrency, includeHidden: true },
    ...{ recursive: true },
  });
  return [...entries];
};

/** Maps walk entries to their paths. */
export const entryPaths = (
  entries: DeepReadonly<readonly WalkEntry[]>,
): string[] => entries.map((entry: DeepReadonly<WalkEntry>): string => entry.path);

/** Asserts the presence and absence sets of several walk options. */
export const expectWalks = async (root: string, cases: DeepReadonly<readonly WalkExpectation[]>): Promise<void> => {
  await eachSequential(cases, async (item: DeepReadonly<WalkExpectation>): Promise<void> => {
    const [
      options,
      present,
      absent,
    ] = item;
    const walked: string[] = await names(root, options);
    expect(walked).toEqual(expect.arrayContaining([...present]));
    absent.forEach((entry: string): void => {
      expect(walked).not.toContain(entry);
    });
  });
};

/** Asserts that an operation rejects with a stable fs error code. */
export const expectCode = async (operation: DeepReadonly<Promise<unknown>>, code: string): Promise<void> => {
  const outcomes: readonly PromiseSettledResult<unknown>[] = await Promise.allSettled([operation]);
  const expected = { reason: { code }, status: 'rejected' };
  expect(outcomes[mv('magic0')]).toMatchObject(expected);
};

/** Asserts that a copy between two paths fails with one stable code. */
export const expectCopyFail = async (
  source: string,
  target: string,
  options: DeepReadonly<CopyOptions>,
  code: string,
): Promise<void> => {
  await expectCode(copyTree(
    source,
    target,
    options,
  ), code);
};

/** Asserts that an operation rejects with an aborted signal. */
export const expectInterrupted = async function expectInterrupted(
  start: (signal: DeepReadonly<AbortSignal>) => Promise<unknown>,
): Promise<void> {
  await expectCode(start(AbortSignal.abort()), 'interrupted');
};

/** Asserts that every operation rejects with an `FsError`. */
export const expectFsError = async (...operations: DeepReadonly<readonly Promise<unknown>[]>): Promise<void> => {
  await eachSequential(operations, async (operation): Promise<void> => {
    await expect(operation).rejects.toBeInstanceOf(FsError);
  });
};

/** Creates a tracked root and runs one case against it. */
const runCase = async (run: (fixtureRoot: string) => Promise<void>): Promise<void> => {
  const root: string = await makeRoot();
  runtimeRoots().push(root);
  await run(root);
};

/** Registers named case groups in the current suite. */
export const defineGroups = function defineGroups(groups: DeepReadonly<readonly Group[]>): void {
  describe.each(groups)('$name', (group: DeepReadonly<Group>): void => {
    for (const [name, run] of group.cases) {
      it(name, async (): Promise<void> => await runCase(run));
    }
  });
};
