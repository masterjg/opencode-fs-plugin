import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic0o1000,
  magic0o700,
  magic2,
  magic4,
} from '../magic-numbers.js';
import { makeRoot, runSpec } from '../helpers.js';
import {
  namedKey129,
  namedKey132,
  namedKey157,
  namedKey69,
  namedKey73,
  namedKey80,
} from '../named-keys.js';
import { chmodTool } from '../../src/tools/chmod.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { duTool } from '../../src/tools/du.js';
import { eachSequential } from '../../src/core/sequential.js';
import { findTool } from '../../src/tools/find.js';
import { grepTool } from '../../src/tools/grep.js';
import { lsTool } from '../../src/tools/ls.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';

const FIXTURE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  g1: {
    [namedKey69]: 'hit a\n',
    [namedKey73]: 'hit b\n',
    [namedKey80]: 'miss\n',
  },
  modes: { [namedKey132]: 'x' },
  tree: { [namedKey129]: '1', [namedKey157]: '2' },
};

const FILES: readonly (readonly [string, string])[] = Object.entries(FIXTURE).flatMap(
  ([directory, entries]: readonly [string, Readonly<Record<string, string>>]): readonly (readonly [string, string])[] =>
    Object.entries(entries).map(([name, body]: readonly [string, string]): readonly [string, string] => [
      path.join(directory, name),
      body,
    ]),
);

interface Fixture {
  root: string;
  sb: Sandbox;
}

interface Scenario {
  run: (fixture: DeepReadonly<Fixture>) => Promise<void>;
  title: string;
}

/**
 * Creates a sandbox with the parallel traversal fixture tree.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The sandbox and its root.
 */
const makeFixture = async (prefix: string = 'fs-concurrency-'): Promise<Fixture> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  const targets: readonly string[] = FILES.map(([relative]: readonly [string, string]): string =>
    path.join(root, relative));
  const directories: readonly string[] = [...new Set(targets.map((target: string): string => path.dirname(target)))];
  await Promise.all(
    directories.map(
      async (directory: string): Promise<string | undefined> => await fs.mkdir(directory, { recursive: true }),
    ),
  );
  await Promise.all(
    FILES.map(
      async ([relative, body]: readonly [string, string]): Promise<void> =>
        await fs.writeFile(path.join(root, relative), body),
    ),
  );
  return { root, sb: await Sandbox.create(root) };
};

const SCENARIOS: readonly Scenario[] = [
  {
    run: async ({ sb }: DeepReadonly<Fixture>): Promise<void> => {
      const ordered = await runSpec(
        grepTool,
        {
          paths: ['g1/b.log', 'g1/a.log'],
          pattern: 'hit',
          withFilename: true,
        },
        sb,
        { concurrency: magic4 },
      );
      expect(ordered.result.stdout.toString()).toBe('g1/b.log:hit b\ng1/a.log:hit a\n');
    },
    title: 'keeps explicit grep order under concurrency',
  },
  {
    run: async ({ root, sb }: DeepReadonly<Fixture>): Promise<void> => {
      const [
        recursive,
        found,
        usage,
      ] = await Promise.all([
        runSpec(
          grepTool,
          {
            paths: ['g1'],
            pattern: 'hit',
            recursive: true,
          },
          sb,
          { concurrency: magic4 },
        ),
        runSpec(
          findTool,
          { paths: ['tree'], type: 'f' },
          sb,
          { concurrency: magic4 },
        ),
        runSpec(
          duTool,
          { paths: ['tree'], summarize: true },
          sb,
          { concurrency: magic4 },
        ),
      ]);
      expect(recursive.result.metadata.matched).toBe(true);
      const names: string = found.result.stdout.toString();
      expect(names.includes('one.txt') && names.includes('two.txt')).toBe(true);
      expect(usage.result.metadata.total).toBeGreaterThan(magic0);

      await runSpec(
        chmodTool,
        {
          mode: '700',
          paths: ['modes'],
          recursive: true,
        },
        sb,
        { concurrency: magic4 },
      );
      await eachSequential(['modes/rec/file', 'modes/rec'], async (relative): Promise<void> => {
        const mode: number = (await fs.stat(path.join(root, relative))).mode % magic0o1000;
        expect(mode).toBe(magic0o700);
      });
    },
    title: 'recursive grep, find and du complete with concurrency',
  },
  {
    run: async ({ sb }: DeepReadonly<Fixture>): Promise<void> => {
      const text: string = (
        await runSpec(
          lsTool,
          {
            long: true,
            numericIds: true,
            paths: ['g1', 'tree'],
          },
          sb,
          { concurrency: magic2 },
        )
      ).result.stdout.toString();
      expect(['a.log', 'sub'].every((needle: string): boolean => text.includes(needle))).toBe(true);
    },
    title: 'lists and formats entries with bounded parallelism',
  },
];

describe('parallel traversal', (): void => {
  it.each(SCENARIOS)(
    '$title',
    async (scenario: DeepReadonly<Scenario>): Promise<void> => await scenario.run(await makeFixture()),
  );
});
