import {
  bindTable,
  type CaseEntry,
  type CurlRun,
  echoJson,
  fails,
  payload,
  rejectionMessage,
  run,
  runIn,
  setupSandbox,
  type Task,
  type Url,
  type UrlCase,
} from './curl-support-run.js';
import {
  FIVE,
  HUNDRED,
  NUMBER_50,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_404, NUMBER_5000 } from '../numbers.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { pipeTool } from '../../src/tools/pipe.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { T1 } from './curl-support-cases-request-data.js';
import { withProperty } from '../values.js';

const expectJsonBodies = async (url: Url): Promise<void> => {
  expect(await echoJson(url, { body: 'raw', method: 'POST' })).toMatchObject({ body: 'raw', method: 'POST' });
  expect(
    await echoJson(url, {
      ...{ headers: { ...withProperty('x-custom', '1') }, json: { hello: 'world' } },
      ...{ method: 'PUT' },
    }),
  ).toMatchObject({
    ...{ body: JSON.stringify({ hello: 'world' }), contentType: 'application/json' },
    ...{ method: 'PUT' },
  });
  expect(
    await echoJson(url, {
      ...{ headers: { ...withProperty('Content-Type', 'application/vnd.test+json') }, json: [ONE, TWO] },
      ...{ method: 'POST' },
    }),
  ).toMatchObject({
    contentType: 'application/vnd.test+json',
  });
};

const expectInvalidBodies = async (url: Url): Promise<void> => {
  await fails(
    run({ ...{ body: 'x', json: {} }, ...{ url: url('/echo') } }),
    'invalid',
  );
  await fails(run({ body: 'x', url: url('/echo') }), 'invalid');
  await fails(
    run({ ...{ json: {}, method: 'HEAD' }, ...{ url: url('/echo') } }),
    'invalid',
  );
};

const isTextRequest = (
  request: PermissionAssertInput,
  textUrl: string,
): boolean => request.action === 'webfetch' && request.resources[ZERO] === textUrl;

const runBodySuites = async (url: Url): Promise<void> => {
  await expectJsonBodies(url);
  await expectInvalidBodies(url);
};

const REQUEST_HOOKS: UrlCase[] = [
  async (url: Url): Task => {
    await runBodySuites(url);
  },
  async (url: Url): Task => {
    await fails(run({ url: url('/notfound') }), 'io');
    const emptyMessage: string = await rejectionMessage(run({ url: url('/notfound-empty') }));
    expect(emptyMessage).toBe(`HTTP 404 Not Found for ${url('/notfound-empty')}`);
    const bigMessage: string = await rejectionMessage(run({ url: url('/notfound-big') }));
    expect(bigMessage).toContain('x'.repeat(HUNDRED));
    expect(bigMessage.length).toBeLessThan(NUMBER_5000);
    await fails(run({ url: url('/broken') }), 'io');
    await fails(run({ output: 'missing/text.txt', url: url('/text') }), 'not-found');
    const ignored: CurlRun = await run({ failOnError: false, url: url('/notfound') });
    expect(ignored.result.metadata.status).toBe(NUMBER_404);
    expect(payload(ignored)).toBe('nope\n');
    await fails(run({ maxBytes: FIVE, url: url('/big') }), 'invalid');
    const head: CurlRun = await run({ method: 'HEAD', url: url('/text') });
    expect(head.result.stdout.length).toBe(ZERO);
  },
  async (url: Url): Task => {
    await fails(run({ url: 'not a url' }), 'invalid');
    await fails(run({ url: 'ftp://example.com/file' }), 'unsupported');
    await fails(run({ checksum: 'sha256:zzzz', url: url('/text') }), 'invalid');
    await fails(run({ checksum: 'sha256', url: url('/text') }), 'invalid');
  },
  async (url: Url): Task => {
    await fails(run({ timeoutMs: HUNDRED, url: url('/slow') }), 'interrupted');
    const sb: Sandbox = await setupSandbox();
    const controller: AbortController = new AbortController();
    setTimeout((): void => {
      const stop = (): void => controller.abort();
      stop();
    }, NUMBER_50);
    await fails(runIn(
      sb,
      { timeoutMs: NUMBER_5000, url: url('/slow') },
      { signal: controller.signal },
    ), 'interrupted');
    await fails(runIn(
      sb,
      { url: url('/text') },
      { signal: AbortSignal.abort() },
    ), 'interrupted');
    await fails(run({ url: 'http://127.0.0.1:1/' }), 'io');
  },
  async (url: Url): Task => {
    const input: Record<string, unknown> = { url: url('/text') };
    await expect(runIn(
      await setupSandbox(),
      input,
      { deny: true },
    )).rejects.toThrow(/permission denied/u);
  },
  async (url: Url): Task => {
    const sb: Sandbox = await setupSandbox();
    const stages: readonly { args: Record<string, unknown>; tool: string }[] = [
      { args: { url: url('/text') }, tool: 'curl' },
      { args: { pattern: 'hello' }, tool: 'grep' },
      { args: { lines: true }, tool: 'wc' },
    ];
    const result: RunSpecResult<unknown> = await runSpec(
      pipeTool,
      { stages },
      sb,
    );
    expect(payload(result).trim()).toBe('1');
    expect(
      result.requests.some(
        (request: PermissionAssertInput): boolean => isTextRequest(request, url('/text')),
      ),
    ).toBe(true);
    expect(result.requests.some((request: PermissionAssertInput): boolean => request.action === 'fs_curl')).toBe(
      false,
    );
  },
];

/** Builds the request-focused curl cases. */
export const requestCases = function requestCases(url: Url): readonly CaseEntry[] {
  const entries: CaseEntry[] = [];
  for (const entry of bindTable(
    T1,
    REQUEST_HOOKS,
    url,
  )) {
    entries.push(entry);
  }
  return entries;
};
