import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type AnySpec,
  type CaseContext,
  type CaseExpectation,
  type ToolCase,
  toolCase,
} from '../cases.js';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  magic0,
  magic1,
  magic200,
  magic4096,
} from '../magic-numbers.js';
import {
  makeRoot,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { Sandbox } from '../../src/core/sandbox.js';

export type StatfsValue = Record<'type' | 'bsize' | 'blocks' | 'bfree' | 'bavail' | 'files' | 'ffree', number>;

export type Row = readonly [
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string,
  prepare?: (context: DeepReadonly<CaseContext>) => void | Promise<void>,
];

export type Scenario = readonly [name: string, body: (context: DeepReadonly<CaseContext>) => Promise<void>];

/** Builds a response body stream from fixed chunks. */
const streamFor = function streamFor(
  chunks: DeepReadonly<readonly Buffer[]>,
  failCancel: boolean,
): ReadableStream<Uint8Array> {
  let index: number = magic0;
  return new ReadableStream<Uint8Array>({
    cancel(): void {
      if (failCancel) {
        throw new Error('cancel failed');
      }
    },
    pull(controller: DeepReadonly<ReadableStreamDefaultController<Uint8Array>>): void {
      const chunk: DeepReadonly<Buffer> | undefined = chunks[index];
      if (chunk === NO_VALUE) {
        controller.close();
        return;
      }
      index += magic1;
      controller.enqueue(chunk);
    },
  });
};

export const harness = {
  /**
   * Queues a fault for the active test.
   *
   * @param fault - Fault to append.
   */
  add: (fault: DeepReadonly<Fault>): void => {
    faultRuntime().faults.push(fault);
  },

  /** Builds a normal response body. */
  body: (chunks: DeepReadonly<readonly Buffer[]>): ReadableStream<Uint8Array> => streamFor(chunks, false),

  /** Builds a response body whose cancel rejects. */
  cancelBody: (chunks: DeepReadonly<readonly Buffer[]>): ReadableStream<Uint8Array> => {
    const stream: ReadableStream<Uint8Array> = streamFor(chunks, true);
    return stream;
  },

  /**
   * Builds one tool case row.
   *
   * @param row - Case tuple.
   * @returns The tool case.
   */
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

  /**
   * Removes tracked temporary roots.
   *
   * @param roots - Root directories to remove.
   * @returns Resolves after removal.
   */
  clean: async (roots: readonly string[]): Promise<void> => {
    await Promise.all(
      roots.map(async (root: string): Promise<void> => await fs.rm(root, { force: true, recursive: true })),
    );
  },

  /**
   * Creates one errno error.
   *
   * @param code - Node errno code.
   * @returns The error carrying its code.
   */
  errno: (code: string): Error => Object.assign(new Error(code), { code }),

  /**
   * Asserts that a tool invocation fails with a stable code.
   *
   * @param spec - Tool under test.
   * @param input - Raw tool input.
   * @param sb - Sandbox.
   * @param code - Expected error code.
   */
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

  /**
   * Injects one fault and asserts the invocation fails.
   *
   * @param spec - Tool under test.
   * @param input - Raw tool input.
   * @param sb - Sandbox.
   * @param fault - Fault to inject.
   * @param code - Expected error code.
   */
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

  /**
   * Writes several files under a root.
   *
   * @param root - Fixture root.
   * @param entries - Relative names and contents.
   */
  files: async (root: string, entries: DeepReadonly<Readonly<Record<string, string | Buffer>>>): Promise<void> => {
    await Promise.all(
      Object.entries(entries).map(
        async ([name, content]: DeepReadonly<[string, string | Buffer]>): Promise<string> =>
          await harness.put(
            root,
            name,
            content,
          ),
      ),
    );
  },

  /**
   * Writes one file under a root.
   *
   * @param root - Fixture root.
   * @param name - Relative name.
   * @param content - File content.
   * @returns The full path.
   */
  put: async (root: string, name: string, content: DeepReadonly<string | Buffer> = 'x'): Promise<string> => {
    const target: string = path.join(root, name);
    await fs.writeFile(target, content);
    return target;
  },

  /**
   * Queues one fake fetch response.
   *
   * @param status - HTTP status.
   * @param headers - Response headers.
   * @param body - Response body stream.
   */
  queue: (status: number, headers: Headers, body: DeepReadonly<ReadableStream<Uint8Array>>): void => {
    faultRuntime().fetchResponses.push(
      new Response(body, {
        headers,
        status,
        statusText: status === magic200 ? 'OK' : 'Found',
      }),
    );
  },

  /**
   * Injects one fault and returns the successful run result.
   *
   * @param spec - Tool under test.
   * @param input - Raw tool input.
   * @param sb - Sandbox.
   * @param fault - Fault to inject.
   * @returns The run result.
   */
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

  /**
   * Creates the fixture root and sandbox for one test.
   *
   * @returns The root and sandbox.
   */
  setup: async (): Promise<{ root: string; sb: Sandbox }> => {
    const root: string = await makeRoot('fs-tool-fault-');
    const sb: Sandbox = await Sandbox.create(root);
    faultRuntime().roots.push(root);
    return { root, sb };
  },

  /**
   * Builds empty mutable fault state.
   *
   * @returns The initial state.
   */
  state: (): {
    faults: Fault[];
    fetchResponses: Response[];
    roots: string[];
  } => ({
    faults: [],
    fetchResponses: [],
    roots: [],
  }),

  /**
   * Builds a statfs result.
   *
   * @param type - Filesystem magic.
   * @param blocks - Total blocks.
   * @param files - Total files.
   * @returns The statfs value.
   */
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
