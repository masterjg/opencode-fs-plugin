import {
  curlTool,
  headersForRedirect,
  writeChunkFully,
} from '../../src/tools/curl.js';
import { describe, expect } from 'vitest';
import {
  magic0,
  magic2,
  magic302,
  magic303,
  magic307,
} from '../magic-numbers.js';
import {
  namedKey24,
  namedKey25,
  namedKey31,
  namedKey60,
  namedKey65,
  namedKey66,
} from '../named-keys.js';
import { register, type SuiteCase } from './command-security-support.js';
import { crossLab } from './command-security-support-http.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { runSpec } from '../helpers.js';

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
    input: { headers: { [namedKey25]: 'Bearer secret', [namedKey65]: 'secret' } },
    name: 'rejects a cross-origin redirect carrying custom credentials',
    status: magic302,
  },
  {
    input: { body: 'payload', method: 'POST' },
    name: 'rejects a cross-origin 307 redirect that would resend the body',
    status: magic307,
  },
  {
    input: {
      body: 'payload',
      headers: { [namedKey65]: 'secret' },
      method: 'POST',
    },
    name: 'still refuses a 303 that would carry custom auth',
    status: magic303,
  },
  {
    input: { body: 'payload', method: 'POST' },
    name: 'still refuses a cross-origin 302 POST body',
    status: magic302,
  },
];

const REFUSED: readonly RedirectRefusal[] = [
  { error: /cross-origin/u, headers: { [namedKey25]: 'Bearer secret' } },
  { error: /cross-origin/u, headers: { [namedKey65]: 'secret' } },
  { error: /cross-origin/u, method: 'POST' },
  { body: true, error: /cross-origin/u },
  { error: /embedded credentials/u, to: 'https://user@b.test/two' },
  { error: /embedded credentials/u, to: 'https://:pass@b.test/two' },
];

/**
 * Asserts that one redirect policy row is refused.
 *
 * @param row - Refusal row.
 */
const expectHeaderRefusal = function expectHeaderRefusal(row: DeepReadonly<RedirectRefusal>): void {
  expect((): Record<string, string> =>
    headersForRedirect(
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
    expect(lab.target.hits).toBe(magic0);
  },
]);

const CASES: readonly SuiteCase[] = [
  ...REFUSAL_CASES,
  [
    'keeps caller headers on same-origin redirects',
    (): void => {
      const headers: Record<string, string> = {
        [namedKey25]: 'Bearer secret',
        [namedKey31]: 'a=1',
        [namedKey60]: 'Basic x',
        [namedKey66]: 'keep',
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
      for (const row of REFUSED) {
        expectHeaderRefusal(row);
      }
      expect(
        headersForRedirect(
          { [namedKey24]: 'text/plain' },
          source,
          new URL('https://b.test/two'),
          'GET',
          false,
        ),
      ).toEqual({ [namedKey24]: 'text/plain' });
    },
  ],
  [
    'rejects an HTTPS to HTTP downgrade',
    (): void => {
      expect((): Record<string, string> =>
        headersForRedirect(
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
      const partial: {
        write: (
          buffer: DeepReadonly<Buffer>,
          offset: number,
          length: number,
        ) => Promise<{ bytesWritten: number }>;
      } = {
        async write(buffer: DeepReadonly<Buffer>, offset: number, length: number): Promise<{ bytesWritten: number }> {
          await Promise.resolve();
          const bytesWritten: number = Math.min(magic2, length);
          written.push(buffer.subarray(offset, offset + bytesWritten));
          return { bytesWritten };
        },
      };
      await writeChunkFully(partial, Buffer.from('abcdef'));
      expect(Buffer.concat(written).toString('utf8')).toBe('abcdef');

      const zero: { write: () => Promise<{ bytesWritten: number }> } = {
        async write(): Promise<{ bytesWritten: number }> {
          await Promise.resolve();
          return { bytesWritten: magic0 };
        },
      };
      await expect(writeChunkFully(zero, Buffer.from('x'))).rejects.toMatchObject({ code: 'io' });
    },
  ],
];

describe('curl redirect security', (): void => {
  register(CASES);
});
