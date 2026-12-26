import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  FOUR,
  NUMBER_512,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import type { AnySpec } from '../cases.js';
import { chmodTool } from '../../src/tools/chmod.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { duTool } from '../../src/tools/du.js';
import { eachSequential } from '../../src/core/sequential.js';
import { findTool } from '../../src/tools/find.js';
import { fixtureFromData } from './misc-json-fixture.js';
import { grepTool } from '../../src/tools/grep.js';
import { lsTool } from '../../src/tools/ls.js';
import { OCTAL_700 } from '../../src/core/numbers-base.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withProperty } from '../values.js';

interface Fixture {
  root: string;
  sb: Sandbox;
}

interface Scenario {
  run: (fixture: DeepReadonly<Fixture>) => Promise<void>;
  title: string;
}

const FIXTURE_ENTRIES: unknown = {
  ...withProperty('g1/a.log', 'hit a\n'),
  ...withProperty('g1/b.log', 'hit b\n'),
  ...withProperty('g1/c.log', 'miss\n'),
  ...withProperty('modes/rec/file', 'x'),
  ...withProperty('tree/one.txt', '1'),
  ...withProperty('tree/sub/two.txt', '2'),
};
const makeFixture = async (): Promise<Fixture> => await fixtureFromData('fs-concurrency-', FIXTURE_ENTRIES);

interface QueryResults {
  readonly du: DeepReadonly<RunSpecResult<unknown>>;
  readonly find: DeepReadonly<RunSpecResult<unknown>>;
  readonly grep: DeepReadonly<RunSpecResult<unknown>>;
}

const concurrentRun = async function concurrentRun(
  spec: AnySpec,
  input: unknown,
  sb: DeepReadonly<Sandbox>,
): Promise<RunSpecResult<unknown>> {
  const options = { concurrency: FOUR };
  return await runSpec(
    spec,
    input,
    sb,
    options,
  );
};

const GREP_INPUT: Record<string, unknown> = { paths: ['g1'], pattern: 'hit' };
GREP_INPUT.recursive = true;
const FIND_INPUT: Readonly<Record<string, unknown>> = { paths: ['tree'], type: 'f' };
const DU_INPUT: Readonly<Record<string, unknown>> = { paths: ['tree'], summarize: true };

type QueryTuple = readonly [
  RunSpecResult<unknown>,
  RunSpecResult<unknown>,
  RunSpecResult<unknown>,
];

const toQueryResults = (results: DeepReadonly<QueryTuple>): QueryResults => {
  const [
    grep,
    find,
    du,
  ] = results;
  return {
    du,
    find,
    grep,
  };
};

const runParallelQueries = async (sb: DeepReadonly<Sandbox>): Promise<QueryResults> => {
  const queryOf = async (request: Readonly<{ input: unknown; spec: AnySpec }>): Promise<RunSpecResult<unknown>> => {
    const result: RunSpecResult<unknown> = await concurrentRun(
      request.spec,
      request.input,
      sb,
    );
    return result;
  };
  const results = await Promise.all([
    queryOf({ input: GREP_INPUT, spec: grepTool }),
    queryOf({ input: FIND_INPUT, spec: findTool }),
    queryOf({ input: DU_INPUT, spec: duTool }),
  ]);
  return toQueryResults(results);
};

const chmodRecursive = async (fixture: DeepReadonly<Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await concurrentRun(
    chmodTool,
    {
      mode: '700',
      paths: ['modes'],
      recursive: true,
    },
    sb,
  );
  await eachSequential(['modes/rec/file', 'modes/rec'], async (relative): Promise<void> => {
    const mode: number = (await fs.stat(path.join(root, relative))).mode % NUMBER_512;
    expect(mode).toBe(OCTAL_700);
  });
};

const SCENARIOS: readonly Scenario[] = [
  {
    run: async ({ sb }: DeepReadonly<Fixture>): Promise<void> => {
      const input = {
        paths: ['g1/b.log', 'g1/a.log'],
        pattern: 'hit',
        withFilename: true,
      };
      const ordered = await concurrentRun(
        grepTool,
        input,
        sb,
      );
      expect(ordered.result.stdout.toString()).toBe('g1/b.log:hit b\ng1/a.log:hit a\n');
    },
    title: 'keeps explicit grep order under concurrency',
  },
  {
    run: async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const {
        du,
        find,
        grep,
      } = await runParallelQueries(fixture.sb);
      expect(grep.result.metadata.matched).toBe(true);
      const names: string = find.result.stdout.toString();
      expect(names.includes('one.txt') && names.includes('two.txt')).toBe(true);
      expect(du.result.metadata.total).toBeGreaterThan(ZERO);
      await chmodRecursive(fixture);
    },
    title: 'recursive grep, find and du complete with concurrency',
  },
  {
    run: async ({ sb }: DeepReadonly<Fixture>): Promise<void> => {
      const result = await runSpec(
        lsTool,
        { ...{ long: true, numericIds: true }, ...{ paths: ['g1', 'tree'] } },
        sb,
        { concurrency: TWO },
      );
      const text: string = result.result.stdout.toString();
      expect(['a.log', 'sub'].every((needle: string): boolean => text.includes(needle))).toBe(true);
    },
    title: 'lists and formats entries with bounded parallelism',
  },
];

const registerScenarios = (): void => {
  SCENARIOS.forEach((scenario: DeepReadonly<Scenario>): void => {
    it(scenario.title, async (): Promise<void> => await scenario.run(await makeFixture()));
  });
};

describe('parallel traversal', registerScenarios);
