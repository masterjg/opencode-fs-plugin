import * as fc from 'fast-check';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expect,
  test,
} from 'vitest';
import { makeSandbox, runSpec } from '../helpers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';

interface ZipFileSpec {
  readonly body: string;
  readonly name: number;
}

const writeZipInputs = async function writeZipInputs(root: string, unique: readonly ZipFileSpec[]): Promise<void> {
  await eachSequential(unique, async (file): Promise<void> => {
    await fs.writeFile(path.join(root, `${String(file.name)}.txt`), file.body);
  });
};

const verifyZipOutput = async function verifyZipOutput(root: string, unique: readonly ZipFileSpec[]): Promise<void> {
  await eachSequential(unique, async (file): Promise<void> => {
    expect(await fs.readFile(path.join(
      root,
      'out',
      `${String(file.name)}.txt`,
    ), 'utf8')).toBe(file.body);
  });
};

/** Writes unique files, zips them, extracts, and verifies contents. */
const verifyZipRoundtrip = async function verifyZipRoundtrip(files: readonly ZipFileSpec[]): Promise<void> {
  const { root, sb } = await makeSandbox('fs-prop-zip-');
  const unique: readonly ZipFileSpec[] = files.filter(
    (file: ZipFileSpec, index: number): boolean => files.findIndex(
      (other: ZipFileSpec): boolean => other.name === file.name,
    ) === index,
  );
  await writeZipInputs(root, unique);
  const paths: readonly string[] = unique.map((file: ZipFileSpec): string => `${String(file.name)}.txt`);
  await runSpec(
    zipTool,
    { archive: 'archive.zip', paths },
    sb,
  );
  await runSpec(
    unzipTool,
    { ...{ archive: 'archive.zip', directory: 'out' }, ...{ mode: 'extract' } },
    sb,
  );
  await verifyZipOutput(root, unique);
};

test(
  'ZIP roundtrip property preserves arbitrary file contents',
  async (): Promise<void> => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            body: fc.string({ maxLength: mv('magic500') }),
            name: fc.integer({ max: mv('magic1000'), min: mv('magic0') }),
          }),
          { maxLength: mv('magic3'), minLength: mv('magic1') },
        ),
        verifyZipRoundtrip,
      ),
      { numRuns: mv('magic15'), seed: mv('magic42') },
    );
  },
  mv('magic120000'),
);
