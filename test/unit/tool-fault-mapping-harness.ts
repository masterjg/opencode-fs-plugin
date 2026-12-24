import {
  type AnySpec,
  type CaseExpectation,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  emptyState,
  putFile,
  setupSandbox,
  streamFor,
  writeFiles,
} from './tool-fault-mapping-io.js';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  faultFor,
  type Row,
  row,
  rowGroup,
  type Scenario,
  scenarioGroup,
  scenarioList,
  scenarioOf,
  type StatfsValue,
  valueFault,
} from './tool-fault-mapping-row-types.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_200 } from '../numbers.js';
import { PAGE_SIZE } from '../../src/core/numbers.js';
import { removeFaultRoots } from './fault-runtime.js';
import { runSpec } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

export {
  faultFor,
  row,
  rowGroup,
  scenarioOf,
};
export {
  scenarioGroup,
  scenarioList,
  valueFault,
};
export type {
  Row,
  Scenario,
  StatfsValue,
};

interface HarnessTargets {
  readonly sandbox: Sandbox;
}

type Spec = DeepReadonly<AnySpec>;
type SandboxRef = DeepReadonly<HarnessTargets['sandbox']>;

export const harness = {
  /** Queues a fault for the active test. */
  add: (fault: DeepReadonly<Fault>): void => {
    faultRuntime().faults.push(fault);
  },

  /** Queues a rejection fault by operation and path. */
  addFault: (op: string, pathName?: string, code: string = 'EACCES', skip?: number): void => {
    faultRuntime().faults.push(faultFor(
      op,
      pathName,
      code,
      skip,
    ));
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

  clean: removeFaultRoots,

  /** Creates one errno error. */
  errno: (code: string): Error => Object.assign(new Error(code), { code }),

  /** Asserts that a tool invocation fails with a stable code. */
  fail: async (spec: Spec, input: unknown, sb: SandboxRef, code: string = 'access'): Promise<void> => {
    await expect(runSpec(
      spec,
      input,
      sb,
    )).rejects.toMatchObject({ code });
  },

  files: async (
    root: string,
    entries: DeepReadonly<Readonly<Record<string, string | Buffer>>>,
  ): Promise<void> => await writeFiles(root, entries),

  put: async (
    root: string,
    name: string,
    content: DeepReadonly<string | Buffer> = 'x',
  ): Promise<string> => await putFile(
    root,
    name,
    content,
  ),

  /** Queues one fake fetch response. */
  queue: (status: number, headers: Headers, body: DeepReadonly<ReadableStream<Uint8Array>>): void => {
    faultRuntime().fetchResponses.push(
      new Response(body, { ...{ headers, status }, ...{ statusText: status === NUMBER_200 ? 'OK' : 'Found' } }),
    );
  },

  setup: setupSandbox,

  state: emptyState,

  /** Builds a statfs result. */
  statfs: (type: number, blocks: number, files: number): StatfsValue => ({
    ...{ bavail: blocks, bfree: blocks },
    ...{ blocks, bsize: PAGE_SIZE },
    ...{ ffree: files, files },
    ...{ type },
  }),
};

