import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bufferStream,
  pathExists,
  runSpec,
} from '../helpers.js';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import { seed, seedCreate } from './archive-common.js';
import type { Context } from './archive-zip-build.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';

/** Keeps existing gzip inputs and refuses overwrites without force. */
export const gzipKeepFixture = async ({ root, sb }: Context): Promise<void> => {
  await seedCreate(
    root,
    sb,
    { alpha: 'hello' },
    { input: { keep: true, paths: ['alpha'] }, spec: gzipTool },
  );
  expect(await pathExists(path.join(root, 'alpha'))).toBe(true);
  await expect(runSpec(
    gzipTool,
    { paths: ['alpha'] },
    sb,
  )).rejects.toMatchObject({ code: 'exists' });
  await runSpec(
    gzipTool,
    {
      force: true,
      paths: ['alpha'],
      stdout: true,
    },
    sb,
  );
  await expect(runSpec(
    gunzipTool,
    { paths: ['alpha'] },
    sb,
  )).rejects.toMatchObject({ code: 'invalid' });
};

const gzipAlphaRoundTrip = async (fixture: Context): Promise<void> => {
  const { root, sb } = fixture;
  await seed(root, { alpha: 'hello' });
  await runSpec(
    gzipTool,
    { paths: ['alpha'] },
    sb,
  );
  expect(await pathExists(path.join(root, 'alpha'))).toBe(false);
  expect(await pathExists(path.join(root, 'alpha.gz'))).toBe(true);
  await runSpec(
    gunzipTool,
    { paths: ['alpha.gz'] },
    sb,
  );
  expect(await fs.readFile(path.join(root, 'alpha'), 'utf8')).toBe('hello');
  expect(await pathExists(path.join(root, 'alpha.gz'))).toBe(false);
};

const gzipBetaRoundTrip = async (fixture: Context): Promise<void> => {
  const { root, sb } = fixture;
  await seed(root, { beta: 'hello' });
  await runSpec(
    gzipTool,
    { paths: ['beta'] },
    sb,
  );
  const fileStdout = await runSpec(
    gunzipTool,
    { paths: ['beta.gz'], stdout: true },
    sb,
  );
  expect(fileStdout.result.stdout.toString()).toBe('hello');
  await fs.rm(path.join(root, 'beta.gz'));
};

const gzipFileRoundTrip = async (fixture: Context): Promise<void> => {
  await gzipAlphaRoundTrip(fixture);
  await gzipBetaRoundTrip(fixture);
};

const gzipStreamRoundTrip = async (fixture: Context): Promise<void> => {
  const { sb } = fixture;
  const compressed = await runSpec(
    gzipTool,
    { stdout: true },
    sb,
    { stdin: bufferStream('hello') },
  );
  expect(compressed.result.stdout.length).toBeGreaterThan(magic0);
  const decompressed = await runSpec(gunzipTool, { stdout: true }, sb, {
    stdin: bufferStream(compressed.result.stdout),
  });
  expect(decompressed.result.stdout.toString()).toBe('hello');
};

/** Round-trips gzip files and streams. */
export const gzipRoundTripFixture = async (fixture: Context): Promise<void> => {
  await gzipFileRoundTrip(fixture);
  await gzipStreamRoundTrip(fixture);
};
