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
import { namedKey169, namedKey30 } from '../named-keys.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { pipeTool } from '../../src/tools/pipe.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const expectJsonBodies = async (url: Url): Promise<void> => {
  expect(await echoJson(url, { body: 'raw', method: 'POST' })).toMatchObject({ body: 'raw', method: 'POST' });
  expect(
    await echoJson(url, { ...{ headers: { [namedKey169]: '1' }, json: { hello: 'world' } }, ...{ method: 'PUT' } }),
  ).toMatchObject({
    ...{ body: JSON.stringify({ hello: 'world' }), contentType: 'application/json' },
    ...{ method: 'PUT' },
  });
  expect(
    await echoJson(url, {
      ...{ headers: { [namedKey30]: 'application/vnd.test+json' }, json: [mv('magic1'), mv('magic2')] },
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
): boolean => request.action === 'webfetch' && request.resources[mv('magic0')] === textUrl;

const T1: string = `
[["curl request cases","sends text and JSON request bodies",{"$hook":0}],["curl request cases","honors \
failOnError, maxBytes, HEAD and status metadata",{"$hook":1}],["curl request cases","rejects bad URLs, \
schemes and checksums",{"$hook":2}],["curl request cases","times out, aborts, and maps connection \
failures",{"$hook":3}],["curl request cases","propagates permission denials",{"$hook":4}],["curl request \
cases","works as a pipe source",{"$hook":5}]]
`;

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
    expect(bigMessage).toContain('x'.repeat(mv('magic100')));
    expect(bigMessage.length).toBeLessThan(mv('magic5000'));
    await fails(run({ url: url('/broken') }), 'io');
    await fails(run({ output: 'missing/text.txt', url: url('/text') }), 'not-found');
    const ignored: CurlRun = await run({ failOnError: false, url: url('/notfound') });
    expect(ignored.result.metadata.status).toBe(mv('magic404'));
    expect(payload(ignored)).toBe('nope\n');
    await fails(run({ maxBytes: mv('magic5'), url: url('/big') }), 'invalid');
    const head: CurlRun = await run({ method: 'HEAD', url: url('/text') });
    expect(head.result.stdout.length).toBe(mv('magic0'));
  },
  async (url: Url): Task => {
    await fails(run({ url: 'not a url' }), 'invalid');
    await fails(run({ url: 'ftp://example.com/file' }), 'unsupported');
    await fails(run({ checksum: 'sha256:zzzz', url: url('/text') }), 'invalid');
    await fails(run({ checksum: 'sha256', url: url('/text') }), 'invalid');
  },
  async (url: Url): Task => {
    await fails(run({ timeoutMs: mv('magic100'), url: url('/slow') }), 'interrupted');
    const sb: Sandbox = await setupSandbox();
    const controller: AbortController = new AbortController();
    setTimeout((): void => {
      const stop = (): void => controller.abort();
      stop();
    }, mv('magic50'));
    await fails(runIn(
      sb,
      { timeoutMs: mv('magic5000'), url: url('/slow') },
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
