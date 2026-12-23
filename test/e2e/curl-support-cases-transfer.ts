import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bindCases,
  type CaseEntry,
  type CurlRun,
  type CurlView,
  fails,
  headerOf,
  payload,
  run,
  runIn,
  type SandboxRef,
  setup,
  type Task,
  type Url,
} from './curl-support-run.js';
import {
  magic0,
  magic0x00,
  magic0x01,
  magic0xfe,
  magic0xff,
  magic12,
  magic2,
  magic200,
  magic302,
  magic5,
} from '../magic-numbers.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { RunSpecResult } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

type Extra = readonly [
  string,
  string,
  string,
];

const BINARY_BYTES: readonly number[] = [
  magic0x00,
  magic0x01,
  magic0xff,
  magic0xfe,
];

/**
 * Hashes text with SHA-256.
 *
 * @param value - Text to hash.
 * @returns The hex digest.
 */
const sha256 = function sha256(value: string): string {
  return crypto.createHash('sha256').update(value)
    .digest('hex');
};

/**
 * Asserts the fixture binary response bytes and SHA-256 metadata.
 *
 * @param binary - Completed binary run.
 */
const expectBinary = function expectBinary(binary: CurlView): void {
  expect([...binary.result.stdout]).toEqual(BINARY_BYTES);
  expect(binary.result.metadata.sha256).toBe(
    crypto.createHash('sha256').update(Buffer.from(BINARY_BYTES))
      .digest('hex'),
  );
};

/**
 * Checks bare and MD5 checksum downloads against the fixture text.
 *
 * @param root - Sandbox root.
 * @param sb - Sandbox handle.
 * @param url - Fixture URL builder.
 * @param digest - SHA-256 digest.
 */
const expectChecksumAlgorithms = async function expectChecksumAlgorithms(
  root: string,
  sb: SandboxRef,
  url: Url,
  digest: string,
): Task {
  const md5: string = crypto.createHash('md5').update('hello world\n')
    .digest('hex');
  const extras: Extra[] = [
    [
      'bare.txt',
      digest,
      digest,
    ],
    [
      'md5.txt',
      `md5:${md5}`,
      md5,
    ],
  ];
  await eachSequential(extras, async ([
    file,
    checksum,
    expected,
  ]): Task => {
    const extra: RunSpecResult<unknown> = await runIn(sb, {
      checksum,
      output: file,
      url: url('/text'),
    });
    expect(extra.result.metadata.checksum).toBe(expected);
    expect(await fs.readFile(path.join(root, file), 'utf8')).toBe('hello world\n');
  });
};

/** Builds a download input for a fixture endpoint. */
const downloadInput = (
  url: Url,
  suffix: string,
  fields: Readonly<Record<string, unknown>>,
): Record<string, unknown> => ({ ...fields, url: url(suffix) });

const TRANSFER_CASES: readonly (readonly [string, (url: Url) => Task])[] = [
  [
    'fetches text, json and binary bodies',
    async (url: Url): Task => {
      const text: CurlRun = await run({ url: url('/text') });
      expect(payload(text)).toBe('hello world\n');
      expect(text.result.metadata).toMatchObject({
        bytes: magic12,
        output: null,
        status: magic200,
        url: url('/text'),
      });
      expect(headerOf(text.result.metadata, 'x-test')).toBe('yes');
      expect(text.requests[magic0]).toMatchObject({
        action: 'webfetch',
        resources: [url('/text')],
      });
      const json: CurlRun = await run({ url: url('/json') });
      expect(JSON.parse(payload(json))).toEqual({ ok: true });
      const binary: CurlRun = await run({ url: url('/binary') });
      expectBinary(binary);
    },
  ],
  [
    'downloads to a file atomically with checksum verification',
    async (url: Url): Task => {
      const digest: string = sha256('hello world\n');
      const { root, sb }: { root: string; sb: Sandbox } = await setup();
      await fs.mkdir(path.join(root, 'downloads'));
      const saved: RunSpecResult<unknown> = await runIn(
        sb,
        downloadInput(
          url,
          '/text',
          { checksum: `sha256:${digest}`, output: 'downloads/text.txt' },
        ),
      );
      expect(payload(saved)).toContain('Downloaded 12 bytes');
      expect(await fs.readFile(path.join(root, 'downloads/text.txt'), 'utf8')).toBe('hello world\n');
      expect(saved.result.metadata).toMatchObject({ bytes: magic12, sha256: digest });
      await expectChecksumAlgorithms(
        root,
        sb,
        url,
        digest,
      );
      await fails(
        runIn(sb, downloadInput(
          url,
          '/text',
          { checksum: 'sha256:deadbeef', output: 'mismatch.txt' },
        )),
        'checksum',
      );
      expect(await fs.readdir(root)).not.toContain('mismatch.txt');
    },
  ],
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

/**
 * Builds the transfer-focused curl cases.
 *
 * @param url - Fixture URL builder.
 * @returns Named async test bodies.
 */
export const transferCases = (url: Url): readonly CaseEntry[] => bindCases(TRANSFER_CASES, url);
