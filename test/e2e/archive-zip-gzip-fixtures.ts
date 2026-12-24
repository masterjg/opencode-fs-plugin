import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bufferStream,
  pathExists,
  runSpec,
} from '../helpers.js';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  rejectCall,
  runCall,
  seed,
} from './archive-common.js';
import type { Context } from './archive-zip-build.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

type Fix = Context;
type Body = (fixture: Fix) => Promise<void>;

/** Keeps existing gzip inputs and refuses overwrites without force. */
export const gzipKeepFixture: Body = async ({ root, sb }) => {
  await seed({ files: { alpha: 'hello' }, root });
  await runCall(sb, [gzipTool, { keep: true, paths: ['alpha'] }]);
  expect(await pathExists(path.join(root, 'alpha'))).toBe(true);
  await rejectCall(sb, { call: [gzipTool, { paths: ['alpha'] }], code: 'exists' });
  await runCall(sb, [gzipTool, {
    force: true,
    paths: ['alpha'],
    stdout: true,
  }]);
  await rejectCall(sb, { call: [gunzipTool, { paths: ['alpha'] }], code: 'invalid' });
};

const gzipAlphaRoundTrip = async function gzipAlphaRoundTrip(
  ...args: readonly [fixture: Context]
): Promise<void> {
  const [fixture] = args;
  await seed({ files: { alpha: 'hello' }, root: fixture.root });
  await runCall(fixture.sb, [gzipTool, { paths: ['alpha'] }]);
  expect(await pathExists(path.join(fixture.root, 'alpha'))).toBe(false);
  expect(await pathExists(path.join(fixture.root, 'alpha.gz'))).toBe(true);
  await runCall(fixture.sb, [gunzipTool, { paths: ['alpha.gz'] }]);
  expect(await fs.readFile(path.join(fixture.root, 'alpha'), 'utf8')).toBe('hello');
  expect(await pathExists(path.join(fixture.root, 'alpha.gz'))).toBe(false);
};

const gzipBetaRoundTrip: Body = async fixture => {
  const name: string = 'beta';
  await seed({ files: { [name]: 'hello' }, root: fixture.root });
  await runCall(fixture.sb, [gzipTool, { paths: [name] }]);
  const fileStdout = await runCall(fixture.sb, [gunzipTool, { paths: ['beta.gz'], stdout: true }]);
  expect(fileStdout.result.stdout.toString()).toBe('hello');
  await fs.rm(path.join(fixture.root, 'beta.gz'));
};

const gzipStreamRoundTrip: Body = async fixture => {
  const compressed = await runSpec(gzipTool, { stdout: true }, fixture.sb, {
    stdin: bufferStream('hello'),
  });
  expect(compressed.result.stdout.length).toBeGreaterThan(mv('magic0'));
  const decompressed = await runSpec(gunzipTool, { stdout: true }, fixture.sb, {
    stdin: bufferStream(compressed.result.stdout),
  });
  expect(decompressed.result.stdout.toString()).toBe('hello');
};

/** Round-trips gzip files and streams. */
export const gzipRoundTripFixture: Body = async fixture => {
  await gzipAlphaRoundTrip(fixture);
  await gzipBetaRoundTrip(fixture);
  await gzipStreamRoundTrip(fixture);
};
