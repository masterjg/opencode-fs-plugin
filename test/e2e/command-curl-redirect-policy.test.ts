import {
  curlTool,
  headersForRedirect,
  writeChunkFully,
} from '../../src/tools/curl.js';
import { describe, expect } from 'vitest';
import {
  NUMBER_302,
  NUMBER_303,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { register, type SuiteCase } from './command-security-support.js';
import { crossLab } from './command-security-support-http.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NUMBER_307 } from '../numbers.js';
import { runSpec } from '../helpers.js';
import { withProperty } from '../values.js';

/** One cross-origin redirect refusal row. */
interface RefusalRow {
  readonly input: Record<string, unknown>;
  readonly name: string;
  readonly status: number;
}

/** One direct header-policy refusal row. */
interface RedirectRefusal {
  readonly body?: boolean;
  readonly error: RegExp;
  readonly headers?: Record<string, string>;
  readonly method?: string;
  readonly to?: string;
}

const source: URL = new URL('https://a.test/one');

const REFUSALS: readonly RefusalRow[] = [
  {
    input: { headers: { ...withProperty('Authorization', 'Bearer secret'), ...withProperty('X-Api-Key', 'secret') } },
    name: 'rejects a cross-origin redirect carrying custom credentials',
    status: NUMBER_302,
  },
  {
    input: { body: 'payload', method: 'POST' },
    name: 'rejects a cross-origin 307 redirect that would resend the body',
    status: NUMBER_307,
  },
  {
    input: { ...{ body: 'payload', headers: { ...withProperty('X-Api-Key', 'secret') } }, ...{ method: 'POST' } },
    name: 'still refuses a 303 that would carry custom auth',
    status: NUMBER_303,
  },
  {
    ...{ input: { body: 'payload', method: 'POST' }, name: 'still refuses a cross-origin 302 POST body' },
    ...{ status: NUMBER_302 },
  },
];

const REFUSED: readonly RedirectRefusal[] = [
  { error: /cross-origin/u, headers: { ...withProperty('Authorization', 'Bearer secret') } },
  { error: /cross-origin/u, headers: { ...withProperty('X-Api-Key', 'secret') } },
  { error: /cross-origin/u, method: 'POST' },
  { body: true, error: /cross-origin/u },
  { error: /embedded credentials/u, to: 'https://user@b.test/two' },
  { error: /embedded credentials/u, to: 'https://:pass@b.test/two' },
];

/** Asserts that one redirect policy row is refused. */
const expectHeaderRefusal = function expectHeaderRefusal(row: DeepReadonly<RedirectRefusal>): void {
  expect((): Record<string, string> => headersForRedirect(
    row.headers ?? {},
    source,
    new URL(row.to ?? 'https://b.test/two'),
    row.method ?? 'GET',
    row.body ?? false,
  )).toThrow(row.error);
};

const REFUSAL_CASES: readonly SuiteCase[] = REFUSALS.map((item: DeepReadonly<RefusalRow>): SuiteCase => [
  item.name,
  async (): Promise<void> => {
    const lab = await crossLab(item.status);
    await expect(runSpec(
      curlTool,
      { url: `${lab.source.url}/start`, ...item.input },
      lab.sb,
    )).rejects.toMatchObject({
      code: 'unsupported',
    });
    expect(lab.target.hits).toBe(ZERO);
  },
]);

const CASES: readonly SuiteCase[] = [
  ...REFUSAL_CASES,
  [
    'keeps caller headers on same-origin redirects',
    (): void => {
      const headers: Record<string, string> = {
        ...{ ...withProperty('Authorization', 'Bearer secret'), ...withProperty('Cookie', 'a=1') },
        ...{ ...withProperty('Proxy-Authorization', 'Basic x'), ...withProperty('X-Test', 'keep') },
      };
      const same: Record<string, string> = headersForRedirect(
        headers,
        source,
        new URL('https://a.test/two'),
        'GET',
        false,
      );
      expect(same).toBe(headers);
    },
  ],
  [
    'rejects cross-origin redirects with credentials, unsafe methods or a body',
    (): void => {
      REFUSED.forEach((row: DeepReadonly<RedirectRefusal>): void => {
        expectHeaderRefusal(row);
      });
      expect(
        headersForRedirect(
          { ...withProperty('Accept', 'text/plain') },
          source,
          new URL('https://b.test/two'),
          'GET',
          false,
        ),
      ).toEqual({ ...withProperty('Accept', 'text/plain') });
    },
  ],
  [
    'rejects an HTTPS to HTTP downgrade',
    (): void => {
      expect((): Record<string, string> => headersForRedirect(
        {},
        new URL('https://a.test/'),
        new URL('http://a.test/'),
        'GET',
        false,
      )).toThrow(/HTTPS to HTTP/u);
    },
  ],
  [
    'writes partial chunks fully and rejects zero progress',
    async (): Promise<void> => {
      const written: Buffer[] = [];
      const partial = {
        write: async (
          buffer: DeepReadonly<Buffer>,
          offset: number,
          length: number,
        ): Promise<{ bytesWritten: number }> => {
          const cap: number = TWO;
          const bytesWritten: number = length > cap ? cap : length;
          await Promise.resolve();
          written.push(buffer.subarray(offset, offset + bytesWritten));
          return { bytesWritten };
        },
      };
      await writeChunkFully(partial, Buffer.from('abcdef'));
      expect(Buffer.concat(written).toString('utf8')).toBe('abcdef');

      const zero: { write: () => Promise<{ bytesWritten: number }> } = {
        async write(): Promise<{ bytesWritten: number }> {
          await Promise.resolve();
          return { bytesWritten: ZERO };
        },
      };
      await expect(writeChunkFully(zero, Buffer.from('x'))).rejects.toMatchObject({ code: 'io' });
    },
  ],
];

describe('curl redirect security', (): void => {
  register(CASES);
});
