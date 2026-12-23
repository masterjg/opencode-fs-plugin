import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CurlRun,
  fails,
  headerOf,
  payload,
  run,
  runIn,
  setup,
  type Task,
  type Url,
} from './curl-support-run.js';
import {
  magic0,
  magic2,
  magic302,
  magic5,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Builds a download input for a fixture endpoint. */
export const downloadInput = (
  url: Url,
  suffix: string,
  fields: Readonly<Record<string, unknown>>,
): Record<string, unknown> => ({ ...fields, url: url(suffix) });

const EXTRA_TRANSFER_CASES: readonly (readonly [string, (url: Url) => Task])[] = [
  [
    'leaves no temp files behind when a download fails',
    async (url: Url): Task => {
      const { root, sb }: { root: string; sb: Sandbox } = await setup();
      await fs.mkdir(path.join(root, 'out'));
      await fails(runIn(sb, downloadInput(
        url,
        '/big',
        { maxBytes: magic5, output: 'out/big.txt' },
      )), 'invalid');
      expect(await fs.readdir(path.join(root, 'out'))).toEqual([]);
    },
  ],
  [
    'follows redirects, rewrites 303, and bounds redirect loops',
    async (url: Url): Task => {
      const followed: CurlRun = await run({ url: url('/redirect') });
      expect(payload(followed)).toBe('hello world\n');
      expect(followed.result.metadata.url).toBe(url('/text'));
      expect(
        followed.requests.map((request: PermissionAssertInput): string | undefined => request.resources[magic0]),
      ).toEqual([url('/redirect'), url('/text')]);
      const posted: CurlRun = await run({
        body: 'payload',
        method: 'POST',
        url: url('/redirect-303'),
      });
      expect(payload(posted)).toBe('hello world\n');
      await fails(run({ maxRedirects: magic2, url: url('/loop') }), 'io');
      const manual: CurlRun = await run({ followRedirects: false, url: url('/redirect') });
      expect(manual.result.metadata.status).toBe(magic302);
      expect(headerOf(manual.result.metadata, 'location')).toBe('/text');
      await fails(run({ url: url('/bad-scheme') }), 'unsupported');
      await fails(run({ url: url('/bad-location') }), 'io');
      await fails(run({ maxRedirects: magic0, url: url('/loop') }), 'io');
    },
  ],
];

export { EXTRA_TRANSFER_CASES };
