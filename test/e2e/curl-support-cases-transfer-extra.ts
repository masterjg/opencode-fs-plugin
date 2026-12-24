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
import {
  FIVE,
  NUMBER_302,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withProperty } from '../values.js';

/** Builds a download input for a fixture endpoint. */
export const downloadInput = (
  url: Url,
  suffix: string,
  fields: Readonly<Record<string, unknown>>,
): Record<string, unknown> => ({ ...fields, url: url(suffix) });

const T1: unknown = [
  [
    'curl transfer cases',
    'leaves no temp files behind when a download fails',
    withProperty('$hook', ZERO),
  ],
  [
    'curl transfer cases',
    'follows redirects, rewrites 303, and bounds redirect loops',
    withProperty('$hook', ONE),
  ],
];

const EXTRA_HOOKS: readonly UrlCase[] = [
  async (url: Url): Task => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.mkdir(path.join(root, 'out'));
    await fails(runIn(sb, downloadInput(
      url,
      '/big',
      { maxBytes: FIVE, output: 'out/big.txt' },
    )), 'invalid');
    expect(await fs.readdir(path.join(root, 'out'))).toEqual([]);
  },
  async (url: Url): Task => {
    const followed: CurlRun = await run({ url: url('/redirect') });
    expect(payload(followed)).toBe('hello world\n');
    expect(followed.result.metadata.url).toBe(url('/text'));
    expect(
      followed.requests.map((request: PermissionAssertInput): string | undefined => request.resources[ZERO]),
    ).toEqual([url('/redirect'), url('/text')]);
    const posted: CurlRun = await run({ ...{ body: 'payload', method: 'POST' }, ...{ url: url('/redirect-303') } });
    expect(payload(posted)).toBe('hello world\n');
    await fails(run({ maxRedirects: TWO, url: url('/loop') }), 'io');
    const manual: CurlRun = await run({ followRedirects: false, url: url('/redirect') });
    expect(manual.result.metadata.status).toBe(NUMBER_302);
    expect(headerOf(manual.result.metadata, 'location')).toBe('/text');
    await fails(run({ url: url('/bad-scheme') }), 'unsupported');
    await fails(run({ url: url('/bad-location') }), 'io');
    await fails(run({ maxRedirects: ZERO, url: url('/loop') }), 'io');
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
