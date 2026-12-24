import { runSpec, type RunSpecResult } from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import type { Fault } from './fault-proxy.js';
import { faultFor } from './tool-fault-mapping-row-types.js';
import { harness } from './tool-fault-mapping-harness.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

type Spec = DeepReadonly<AnySpec>;
type RunResult = RunSpecResult<unknown>;
type SandboxRef = DeepReadonly<Sandbox>;
type CheckRow = readonly [input: unknown, code: string];
type ValueRow = readonly [input: unknown, fault: DeepReadonly<Fault>];
type SeedRow = readonly [name: string, content: string | Buffer];

/** One fault table row: input and an encoded operation, path, code, skip and expected code. */
export type FaultCase = readonly [input: unknown, spec: string];

interface ParsedFault {
  readonly expected: string | undefined;
  readonly fault: Fault;
}

interface ToolHarness {
  readonly check: (sb: SandboxRef, row: DeepReadonly<CheckRow>) => Promise<void>;
  readonly fail: (sb: SandboxRef, rows: DeepReadonly<readonly FaultCase[]>) => Promise<void>;
  readonly fault: (sb: SandboxRef, row: DeepReadonly<FaultCase>) => Promise<RunSpecResult<unknown>>;
  readonly run: (sb: SandboxRef, input: unknown) => Promise<RunSpecResult<unknown>>;
  readonly value: (sb: SandboxRef, row: DeepReadonly<ValueRow>) => Promise<RunSpecResult<unknown>>;
}

const parseFault = function parseFault(entry: string): ParsedFault {
  const [
    op = '',
    pathName,
    code,
    skipText,
    expected,
  ] = entry.split(':');
  const skip: number | undefined = skipText === NO_VALUE ? NO_VALUE : Number.parseInt(skipText, mv('magic10'));
  const fault: Fault = faultFor(
    op,
    pathName,
    code,
    skip,
  );
  return { expected, fault };
};

const runWithFault = async (
  spec: Spec,
  sb: SandboxRef,
  pair: DeepReadonly<readonly [unknown, Fault]>,
): Promise<RunSpecResult<unknown>> => {
  harness.add(pair[mv('magic1')]);
  const result: RunSpecResult<unknown> = await runSpec(
    spec,
    pair[mv('magic0')],
    sb,
  );
  return result;
};

type FailRunner = (sb: SandboxRef, rows: DeepReadonly<readonly FaultCase[]>) => Promise<void>;

const bindFail = (
  spec: Spec,
): FailRunner => async (
  sb: SandboxRef,
  rows: DeepReadonly<readonly FaultCase[]>,
): Promise<void> => {
  await eachSequential(rows, async ([input, entry]): Promise<void> => {
    const parsed: ParsedFault = parseFault(entry);
    harness.add(parsed.fault);
    await harness.fail(
      spec,
      input,
      sb,
      parsed.expected,
    );
  });
};

const bindFault = function bindFault(
  spec: Spec,
): (sb: SandboxRef, row: DeepReadonly<FaultCase>) => Promise<RunSpecResult<unknown>> {
  return async (sb: SandboxRef, row: DeepReadonly<FaultCase>): Promise<RunSpecResult<unknown>> => {
    const [input, entry] = row;
    return await runWithFault(
      spec,
      sb,
      [input, parseFault(entry).fault],
    );
  };
};

/** Builds a writer that stores paired files under one root. */
export const seedFor = function seedFor(
  root: string,
): (entries: DeepReadonly<readonly SeedRow[]>) => Promise<void> {
  return async (entries: DeepReadonly<readonly SeedRow[]>): Promise<void> => {
    await harness.files(root, Object.fromEntries(entries));
  };
};

const checkSpec = async (
  spec: Spec,
  sb: SandboxRef,
  [input, code]: DeepReadonly<CheckRow>,
): Promise<void> => {
  const args: [
    Spec,
    unknown,
    SandboxRef,
    string,
  ] = [
    spec,
    input,
    sb,
    code,
  ];
  await harness.fail(...args);
};

const bindCheck = (spec: Spec): ToolHarness['check'] => async (
  sb: SandboxRef,
  row: DeepReadonly<CheckRow>,
): Promise<void> => {
  const args: [
    Spec,
    SandboxRef,
    DeepReadonly<CheckRow>,
  ] = [
    spec,
    sb,
    row,
  ];
  await checkSpec(...args);
};

/** Builds the fault, check and run helpers for one tool spec. */
export const toolHarness = (spec: Spec): ToolHarness => ({
  check: bindCheck(spec),
  fail: bindFail(spec),
  fault: bindFault(spec),
  run: async (
    sb: SandboxRef,
    input: unknown,
  ): Promise<RunResult> => await runSpec(
    spec,
    input,
    sb,
  ),
  value: async (sb: SandboxRef, row: DeepReadonly<ValueRow>): Promise<RunSpecResult<unknown>> => {
    harness.add(row[mv('magic1')]);
    return await runSpec(
      spec,
      row[mv('magic0')],
      sb,
    );
  },
});
