import {
  errorOf,
  jsonRecordOf,
  recordOf,
} from '../values.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Builds an absolute fixture URL from a path suffix. */
export type UrlBuilder = (suffix: string) => string;

export type CurlRun = { root: string } & RunSpecResult<unknown>;

/** Short URL builder used by the curl case tables. */
export type Url = UrlBuilder;

/** Promise returned by an async test body. */
export type Task = Promise<void>;

/** One URL-driven case body. */
export type UrlCase = (url: Url) => Task;

/** One named async test row. */
export type CaseEntry = readonly [string, () => Task];

/** Read-only sandbox view used by support helpers. */
export type SandboxRef = DeepReadonly<Sandbox>;

/** Read-only curl run view used by support helpers. */
export type CurlView = DeepReadonly<CurlRun>;

/**
 * Binds URL-driven case bodies to a fixture URL.
 *
 * @param rows - Case name and body pairs.
 * @param url - Fixture URL builder.
 * @returns Named async test entries.
 */
export const bindCases = function bindCases(
  rows: readonly (readonly [string, UrlCase])[],
  url: Url,
): readonly CaseEntry[] {
  return rows.map(([name, body]: readonly [string, UrlCase]): CaseEntry => [name, async (): Task => await body(url)]);
};

/**
 * Creates an empty sandbox.
 *
 * @returns The sandbox root and handle.
 */
export const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return await makeSandbox('fs-curl-');
};

/**
 * Runs the curl tool in a fresh sandbox.
 *
 * @param input - Tool input.
 * @returns The completed run and its root.
 */
export const run = async function run(input: DeepReadonly<Record<string, unknown>>): Promise<CurlRun> {
  const made: { root: string; sb: Sandbox } = await setup();
  const result: RunSpecResult<unknown> = await runSpec(
    curlTool,
    input,
    made.sb,
  );
  return { root: made.root, ...result };
};

/**
 * Runs the curl tool in a given sandbox.
 *
 * @param sb - Sandbox to use.
 * @param input - Tool input.
 * @param options - Run options.
 * @returns The completed run.
 */
export const runIn = async (
  sb: DeepReadonly<Sandbox>,
  input: DeepReadonly<Record<string, unknown>>,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> => await runSpec(
  curlTool,
  input,
  sb,
  options,
);

/**
 * Returns a result's stdout as text.
 *
 * @param result - Completed tool run.
 * @returns The decoded standard output.
 */
export const payload = (result: DeepReadonly<RunSpecResult<unknown>>): string => result.result.stdout.toString();

/**
 * Asserts that a promise rejects with the given error code.
 *
 * @param promise - Promise expected to reject.
 * @param code - Expected error code.
 */
export const fails = async (promise: DeepReadonly<Promise<unknown>>, code: string): Promise<void> => {
  await expect(promise).rejects.toMatchObject({ code });
};

/**
 * Reads one header value from run metadata.
 *
 * @param metadata - Run metadata.
 * @param name - Header name.
 * @returns The header value.
 */
export const headerOf = (
  metadata: DeepReadonly<Record<string, unknown>>,
  name: string,
): unknown => recordOf(metadata.headers, 'headers')[name];

/**
 * Returns the message of a rejected promise.
 *
 * @param promise - Promise expected to reject.
 * @returns The rejection message.
 */
export const rejectionMessage = async function rejectionMessage(
  promise: DeepReadonly<Promise<unknown>>,
): Promise<string> {
  try {
    await promise;
  } catch (error: unknown) {
    return errorOf(error).message;
  }
  throw new Error('expected rejection');
};

/**
 * Sends an echo request and returns its JSON response.
 *
 * @param url - Fixture URL builder.
 * @param input - Extra request fields.
 * @returns The parsed response body.
 */
export const echoJson = async (
  url: UrlBuilder,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<Record<string, unknown>> => {
  const result: CurlRun = await run({ url: url('/echo'), ...input });
  return jsonRecordOf(payload(result));
};
