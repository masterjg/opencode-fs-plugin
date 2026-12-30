import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

interface CodedError extends Error {
  readonly code?: string;
}

interface ToolCalls<I> {
  readonly error: (input: NoInfer<Ro<I>>) => Promise<CodedError>;
  readonly fail: (input: NoInfer<Ro<I>>, expected: Readonly<Record<string, unknown>>) => Promise<void>;
  readonly invoke: (input: NoInfer<Ro<I>>) => Promise<ToolResult>;
  readonly text: (input: NoInfer<Ro<I>>) => Promise<string>;
}

interface CallFixture {
  readonly ctx: Ro<RunContext>;
}

/**
 * Handles the calls operation.
 *
 * @param tool The tool input.
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const calls = <I>(tool: Ro<ToolSpec<I>>, fixture: Ro<CallFixture>): ToolCalls<I> => {
  /**
   * Runs the configured value.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  const run = async (input: NoInfer<Ro<I>>): Promise<ToolResult> => await toolInvoker.invoke(
    tool,
    fixture,
    input,
  );

  /**
   * Handles the error operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  const error = async (input: NoInfer<Ro<I>>): Promise<CodedError> => {
    try {
      await run(input);
    } catch (caught: unknown) {
      if (caught instanceof Error) {
        return caught;
      }
      return new Error('non-error rejection');
    }
    throw new Error('expected rejection');
  };
  return {
    error,

    /**
     * Handles the fail operation.
     *
     * @param input The input argument.
     * @param expected The expected input.
     */
    fail: async (input: NoInfer<Ro<I>>, expected: Readonly<Record<string, unknown>>): Promise<void> => {
      expect(await error(input)).toMatchObject(expected);
    },
    invoke: run,

    /**
     * Handles the text operation.
     *
     * @param input The input argument.
     * @returns The resulting value.
     */
    text: async (input: NoInfer<Ro<I>>): Promise<string> => (await run(input)).stdout.toString('utf8'),
  };
};

/**
 * Shared assertion and invocation helpers for system tool calls.
 */
export const curlToolCalls = {
  calls,
};
