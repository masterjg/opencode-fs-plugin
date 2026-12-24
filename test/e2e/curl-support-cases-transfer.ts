import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bindTable,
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
import { downloadInput, extraTransferCases } from './curl-support-cases-transfer-extra.js';
import {
  ONE,
  TWELVE,
  ZERO,
} from '../../src/core/numbers.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NUMBER_200 } from '../numbers.js';
import type { RunSpecResult } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withProperty } from '../values.js';

type Extra = readonly [
  string,
  string,
  string,
];

const BINARY_BYTES: readonly number[] = [...Buffer.from('0001fffe', 'hex')];

/** Hashes text with SHA-256. */
const sha256 = function sha256(value: string): string {
  return crypto.createHash('sha256').update(value)
    .digest('hex');
};

/** Asserts the fixture binary response bytes and SHA-256 metadata. */
const expectBinary = function expectBinary(binary: CurlView): void {
  expect([...binary.result.stdout]).toEqual(BINARY_BYTES);
  expect(binary.result.metadata.sha256).toBe(
    crypto.createHash('sha256').update(Buffer.from(BINARY_BYTES))
      .digest('hex'),
  );
};

/** Checks bare and MD5 checksum downloads against the fixture text. */
const checksumExtras = (digest: string): Extra[] => {
  const md5: string = crypto.createHash('md5').update('hello world\n')
    .digest('hex');
  return [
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
};

const expectChecksumAlgorithms = async (
  root: string,
  sb: SandboxRef,
  url: Url,
  digest: string,
): Task => {
  await eachSequential(checksumExtras(digest), async ([
    file,
    checksum,
    expected,
  ]): Task => {
    const extra: RunSpecResult<unknown> = await runIn(sb, { ...{ checksum, output: file }, ...{ url: url('/text') } });
    expect(extra.result.metadata.checksum).toBe(expected);
    expect(await fs.readFile(path.join(root, file), 'utf8')).toBe('hello world\n');
  });
};

const downloadToFileTest = async function downloadToFileTest(url: Url): Task {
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
  expect(saved.result.metadata).toMatchObject({ bytes: TWELVE, sha256: digest });
  await expectChecksumAlgorithms(
    root,
    sb,
    url,
    digest,
  );
};

const checksumMismatchTest = async function checksumMismatchTest(url: Url): Promise<void> {
  const made: { root: string; sb: Sandbox } = await setup();
  const fields: Record<string, unknown> = { checksum: 'sha256:deadbeef', output: 'mismatch.txt' };
  await fails(runIn(made.sb, downloadInput(
    url,
    '/text',
    fields,
  )), 'checksum');
  expect(await fs.readdir(made.root)).not.toContain('mismatch.txt');
};

const T1: unknown = [
  [
    'curl transfer cases',
    'fetches text, json and binary bodies',
    withProperty('$hook', ZERO),
  ],
  [
    'curl transfer cases',
    'downloads to a file atomically with checksum verification',
    withProperty('$hook', ONE),
  ],
];

const TRANSFER_HOOKS: readonly ((url: Url) => Task)[] = [
  async (url: Url): Task => {
    const text: CurlRun = await run({ url: url('/text') });
    expect(payload(text)).toBe('hello world\n');
    expect(text.result.metadata).toMatchObject({
      ...{ bytes: TWELVE, output: null },
      ...{ status: NUMBER_200, url: url('/text') },
    });
    expect(headerOf(text.result.metadata, 'x-test')).toBe('yes');
    expect(text.requests[ZERO]).toMatchObject({
      action: 'webfetch',
      resources: [url('/text')],
    });
    const json: CurlRun = await run({ url: url('/json') });
    expect(JSON.parse(payload(json))).toEqual({ ok: true });
    const binary: CurlRun = await run({ url: url('/binary') });
    expectBinary(binary);
  },
  async (url: Url): Task => {
    await downloadToFileTest(url);
    await checksumMismatchTest(url);
  },
];

/** Builds the transfer-focused curl cases. */
export const transferCases = (url: Url): readonly CaseEntry[] => [...bindTable(
  T1,
  TRANSFER_HOOKS,
  url,
), ...extraTransferCases({ url })];
