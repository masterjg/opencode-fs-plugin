import {
  type AnySpec,
  type CaseContext,
  type CaseExpectation,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  cleanRoots,
  emptyState,
  putFile,
  setupSandbox,
  streamFor,
  writeFiles,
} from './tool-fault-mapping-io.js';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  magic200,
  magic4096,
} from '../magic-numbers.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

export type StatfsValue = Record<'type' | 'bsize' | 'blocks' | 'bfree' | 'bavail' | 'files' | 'ffree', number>;

export type Row = readonly [
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string,
  prepare?: (context: DeepReadonly<CaseContext>) => void | Promise<void>,
];

export type Scenario = readonly [name: string, body: (context: DeepReadonly<CaseContext>) => Promise<void>];

export const harness = {
  /** Queues a fault for the active test. */
  add: (fault: DeepReadonly<Fault>): void => {
    faultRuntime().faults.push(fault);
  },

  /** Builds a normal response body. */
  body: (chunks: DeepReadonly<readonly Buffer[]>): ReadableStream<Uint8Array> => streamFor(chunks, false),

  /** Builds a response body whose cancel rejects. */
  cancelBody: (chunks: DeepReadonly<readonly Buffer[]>): ReadableStream<Uint8Array> => streamFor(chunks, true),

  /** Builds one tool case row. */
  case: ([
    name,
    spec,
    input,
    expectation,
    prepare,
  ]: DeepReadonly<Row>): ToolCase => {
    if (prepare === NO_VALUE) {
      return toolCase(
        name,
        spec,
        input,
        expectation,
      );
    }
    const base: DeepReadonly<CaseExpectation> = typeof expectation === 'string' ? { error: expectation } : expectation;
    return toolCase(
      name,
      spec,
      input,
      { ...base, before: prepare },
    );
  },

  clean: cleanRoots,

  /** Creates one errno error. */
  errno: (code: string): Error => Object.assign(new Error(code), { code }),

  /** Asserts that a tool invocation fails with a stable code. */
  fail: async (
    spec: DeepReadonly<AnySpec>,
    input: unknown,
    sb: DeepReadonly<Sandbox>,
    code: string = 'access',
  ): Promise<void> => {
    await expect(runSpec(
      spec,
      input,
      sb,
    )).rejects.toMatchObject({ code });
  },

  /** Injects one fault and asserts the invocation fails. */
  fault: async (
    spec: DeepReadonly<AnySpec>,
    input: unknown,
    sb: DeepReadonly<Sandbox>,
    fault: DeepReadonly<Fault>,
    code: string = 'access',
  ): Promise<void> => {
    harness.add(fault);
    await harness.fail(
      spec,
      input,
      sb,
      code,
    );
  },

  files: writeFiles,

  put: putFile,

  /** Queues one fake fetch response. */
  queue: (status: number, headers: Headers, body: DeepReadonly<ReadableStream<Uint8Array>>): void => {
    faultRuntime().fetchResponses.push(
      new Response(body, {
        headers,
        status,
        statusText: status === magic200 ? 'OK' : 'Found',
      }),
    );
  },

  /** Injects one fault and returns the successful run result. */
  runFault: async (
    spec: DeepReadonly<AnySpec>,
    input: unknown,
    sb: DeepReadonly<Sandbox>,
    fault: DeepReadonly<Fault>,
  ): Promise<RunSpecResult<unknown>> => {
    harness.add(fault);
    return await runSpec(
      spec,
      input,
      sb,
    );
  },

  setup: setupSandbox,

  state: emptyState,

  /** Builds a statfs result. */
  statfs: (type: number, blocks: number, files: number): StatfsValue => ({
    bavail: blocks,
    bfree: blocks,
    blocks,
    bsize: magic4096,
    ffree: files,
    files,
    type,
  }),
};

/** Builds a case row that writes one file and queues one fault. */
export const fileFaultRow = (
  name: string,
  spec: AnySpec,
  input: unknown,
  fileName: string,
  fault: DeepReadonly<Fault>,
): Row => [
  name,
  spec,
  input,
  'access',
  async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await harness.put(root, fileName);
    harness.add(fault);
  },
];
