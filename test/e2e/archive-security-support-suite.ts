import * as assertFs from './archive-security-support-suite-assert-fs.js';
import * as assertResult from './archive-security-support-suite-assert.js';
import * as setupArchive from './archive-security-support-suite-setup-archive.js';
import * as setupFs from './archive-security-support-suite-setup-fs.js';
import * as special from './archive-security-support-suite-special.js';
import * as specialMisc from './archive-security-support-suite-special-misc.js';
import * as toolArchive from './archive-security-support-suite-tools-archive.js';
import * as tools from './archive-security-support-suite-tools.js';
import type {
  Args,
  Handler,
  SuiteCase,
  SuiteFixture,
} from './archive-security-support-suite-model.js';
import {
  arrayOf,
  recordOf,
  stringOf,
} from '../values.js';
import type { Fixture, Test } from './archive-security-support-model.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineArchiveTests } from './archive-security-support-runner.js';
import { eachSequential } from '../../src/core/sequential.js';

const MODULES: readonly Readonly<Record<string, unknown>>[] = [
  assertFs,
  assertResult,
  setupArchive,
  setupFs,
  special,
  specialMisc,
  toolArchive,
  tools,
].map((module: unknown): Readonly<Record<string, unknown>> => recordOf(module, 'handler module'));

const isHandler = function isHandler(value: unknown): value is Handler {
  return typeof value === 'function' && typeof Reflect.get(value, 'length') === 'number';
};

const handlerFor = function handlerFor(operation: string): Handler {
  for (const moduleRecord of MODULES) {
    const candidate: unknown = moduleRecord[operation];
    if (isHandler(candidate)) {
      return candidate;
    }
  }
  throw new TypeError(`unknown archive step: ${operation}`);
};

const decodeCase = function decodeCase(value: unknown): SuiteCase {
  const source = recordOf(value, 'archive case');
  const steps: readonly Args[] = arrayOf(source.steps, 'steps')
    .map((step: unknown): Args => arrayOf(step, 'step'));
  const timeout: unknown = source.timeout;
  return {
    group: stringOf(source.group, 'group'),
    name: stringOf(source.name, 'name'),
    steps,
    ...typeof timeout === 'number' ? { timeout } : {},
  };
};

const decodeCases = (data: unknown): readonly SuiteCase[] => arrayOf(data, 'archive suite').map(decodeCase);

const runStep = async (fixture: SuiteFixture, step: Args): Promise<void> => {
  const [operation, ...args] = step;
  await handlerFor(stringOf(operation, 'operation'))(fixture, args);
};

const runSteps = async (
  fixture: SuiteFixture,
  steps: readonly Args[],
): Promise<void> => {
  await eachSequential(steps, async (step: Args): Promise<void> => await runStep(fixture, step));
};

const toTest = (entry: SuiteCase): Test => [
  entry.group,
  entry.name,
  async (fixture: DeepReadonly<Fixture>): Promise<void> => {
    await runSteps(fixture, entry.steps);
  },
  entry.timeout,
];

/** Builds and registers declarative archive test cases. */
export const defineArchiveCases = function defineArchiveCases(data: unknown): void {
  defineArchiveTests(decodeCases(data).map(toTest));
};
