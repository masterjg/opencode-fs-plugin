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
import { ONE, TWO } from '../../src/core/numbers.js';
import { curlTool } from '../../src/tools/curl.js';
import { decodeHookTriples } from './command-data-tables.js';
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

/** Binds a compact JSON table of URL-driven case bodies to one fixture URL. */
export const bindTable = function bindTable(
  text: string,
  hooks: readonly UrlCase[],
  url: Url,
): readonly CaseEntry[] {
  const triples = decodeHookTriples(text, hooks);
  const entries: CaseEntry[] = triples.map((row): CaseEntry => {
    const body = async (): Task => await row[TWO](url);
    const entry: CaseEntry = [row[ONE], body];
    return entry;
  });
  return entries;
};

type CurlInput = DeepReadonly<Record<string, unknown>>;

/** Creates an empty sandbox. */
export const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const made: { root: string; sb: Sandbox } = await makeSandbox('fs-curl-');
  return made;
};

/** Creates and returns only the empty sandbox for a case. */
export const setupSandbox = async function setupSandbox(): Promise<Sandbox> {
  const made: { root: string; sb: Sandbox } = await setup();
  return made.sb;
};

/** Runs the curl tool in a fresh sandbox. */
export const run = async function run(input: DeepReadonly<Record<string, unknown>>): Promise<CurlRun> {
  const made: { root: string; sb: Sandbox } = await setup();
  const result: RunSpecResult<unknown> = await runSpec(
    curlTool,
    input,
    made.sb,
  );
  return { ...result, root: made.root };
};

/** Runs the curl tool in a given sandbox. */
export const runIn = async (
  sb: SandboxRef,
  input: CurlInput,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> => await runSpec(
  curlTool,
  input,
  sb,
  options,
);

/** Returns a result's stdout as text. */
export const payload = function payload(result: DeepReadonly<RunSpecResult<unknown>>): string {
  const stdout: Buffer = result.result.stdout;
  return stdout.toString();
};

/** Asserts that a promise rejects with the given error code. */
export const fails = async function fails(
  promise: DeepReadonly<Promise<unknown>>,
  code: string,
): Promise<void> {
  const expectation = expect(promise).rejects;
  await expectation.toMatchObject({ code });
};

/** Reads one header value from run metadata. */
export const headerOf = (
  metadata: DeepReadonly<Record<string, unknown>>,
  name: string,
): unknown => recordOf(metadata.headers, 'headers')[name];

/** Returns the message of a rejected promise. */
export const rejectionMessage = async function rejectionMessage(
  promise: DeepReadonly<Promise<unknown>>,
): Promise<string> {
  try {
    await promise;
  } catch (error: unknown) {
    const message: string = errorOf(error).message;
    return message;
  }
  throw new Error('expected rejection');
};

/** Sends an echo request and returns its JSON response. */
export const echoJson = async function echoJson(
  url: UrlBuilder,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  const result: CurlRun = await run({ url: url('/echo'), ...input });
  return jsonRecordOf(payload(result));
};
