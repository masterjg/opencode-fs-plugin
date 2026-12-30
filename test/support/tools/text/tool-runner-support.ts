import type { Buf } from '@/core/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '@support/chunk-stream.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { textToolRunnerContext } from '@support/tools/text/text-tool-runner-context.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

/**
 * Handles the rejects tool operation.
 *
 * @param tool The tool input.
 * @param args The args input.
 */
const rejectsTool = async function rejectsTool<I>(
  tool: Ro<ToolSpec<I>>,
  ...args: readonly [
    ctx: Ro<RunContext>,
    input: NoInfer<Ro<I>>,
    code?: string,
    stdin?: Ro<AsyncIterable<Buffer>>,
  ]
): Promise<void> {
  const [
    ctx,
    input,
    code,
    stdin,
  ] = args;
  const expected: string = typeof code === 'undefined' ? 'invalid' : code;
  await expect(toolInvoker.invoke(
    tool,
    { ctx },
    input,
    typeof stdin === 'undefined' ? {} : { stdin },
  )).rejects.toMatchObject({ code: expected });
};

/**
 * Handles the stdin text operation.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const stdinText = function stdinText(value: string): AsyncIterable<Buffer> {
  return chunkStream([Buffer.from(value)]);
};

/**
 * Handles the stream chunks operation.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const streamChunks = function streamChunks(parts: readonly Buf[]): AsyncIterable<Buffer> {
  return chunkStream(parts);
};

/**
 * Creates the reader.
 *
 * @returns The resulting value.
 */
const makeReader = function makeReader(): BufferedStreamReader {
  return new BufferedStreamReader(new ErrnoErrorNormalizer());
};

/**
 * Shared fixtures and helpers for text transform and compare tool tests.
 */
export const toolRunnerSupport = {
  contextFor: textToolRunnerContext.contextFor,
  makeReader,
  rejects: rejectsTool,

  /**
   * Runs the configured value.
   *
   * @param tool The tool input.
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param stdin The stdin input.
   * @returns The resulting value.
   */
  run: async <I>(
    tool: Ro<ToolSpec<I>>,
    ctx: Ro<RunContext>,
    input: NoInfer<Ro<I>>,
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<ToolResult> => await toolInvoker.invoke(
    tool,
    { ctx },
    input,
    typeof stdin === 'undefined' ? {} : { stdin },
  ),
  seedDiffTrees: textToolRunnerContext.seedDiffTrees,
  stdin: stdinText,
  streamChunks,
  text: toolInvoker.text,
  withContext: textToolRunnerContext.withContext,
  withContextOnly: textToolRunnerContext.withContextOnly,
};
