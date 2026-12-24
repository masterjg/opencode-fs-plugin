import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bindTable,
  type CaseEntry,
  type CurlRun,
  fails,
  headerOf,
  payload,
  run,
  runIn,
  setup,
  type Task,
  type Url,
  type UrlCase,
} from './curl-support-run.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Builds a download input for a fixture endpoint. */
export const downloadInput = (
  url: Url,
  suffix: string,
  fields: Readonly<Record<string, unknown>>,
): Record<string, unknown> => ({ ...fields, url: url(suffix) });

const T1: string = `
W1siY3VybCB0cmFuc2ZlciBjYXNlcyIsImxlYXZlcyBubyB0ZW1wIGZpbGVzIGJlaGluZCB3aGVuIGEgZG93bmxvYWQgZmFpbHMi
LHsiJGhvb2siOjB9XSxbImN1cmwgdHJhbnNmZXIgY2FzZXMiLCJmb2xsb3dzIHJlZGlyZWN0cywgcmV3cml0ZXMgMzAzLCBhbmQg
Ym91bmRzIHJlZGlyZWN0IGxvb3BzIix7IiRob29rIjoxfV1d
`;

const EXTRA_HOOKS: readonly UrlCase[] = [
  async (url: Url): Task => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.mkdir(path.join(root, 'out'));
    await fails(runIn(sb, downloadInput(
      url,
      '/big',
      { maxBytes: mv('magic5'), output: 'out/big.txt' },
    )), 'invalid');
    expect(await fs.readdir(path.join(root, 'out'))).toEqual([]);
  },
  async (url: Url): Task => {
    const followed: CurlRun = await run({ url: url('/redirect') });
    expect(payload(followed)).toBe('hello world\n');
    expect(followed.result.metadata.url).toBe(url('/text'));
    expect(
      followed.requests.map((request: PermissionAssertInput): string | undefined => request.resources[mv('magic0')]),
    ).toEqual([url('/redirect'), url('/text')]);
    const posted: CurlRun = await run({ ...{ body: 'payload', method: 'POST' }, ...{ url: url('/redirect-303') } });
    expect(payload(posted)).toBe('hello world\n');
    await fails(run({ maxRedirects: mv('magic2'), url: url('/loop') }), 'io');
    const manual: CurlRun = await run({ followRedirects: false, url: url('/redirect') });
    expect(manual.result.metadata.status).toBe(mv('magic302'));
    expect(headerOf(manual.result.metadata, 'location')).toBe('/text');
    await fails(run({ url: url('/bad-scheme') }), 'unsupported');
    await fails(run({ url: url('/bad-location') }), 'io');
    await fails(run({ maxRedirects: mv('magic0'), url: url('/loop') }), 'io');
  },
];

export const extraTransferCases = function extraTransferCases(
  spec: Readonly<{ url: Url }>,
): readonly CaseEntry[] {
  return bindTable(
    T1,
    EXTRA_HOOKS,
    spec.url,
  );
};
