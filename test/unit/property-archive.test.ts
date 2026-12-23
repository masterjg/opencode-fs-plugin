import * as fc from 'fast-check';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic1000,
  magic120000,
  magic15,
  magic3,
  magic42,
  magic500,
} from '../magic-numbers.js';
import { makeSandbox, runSpec } from '../helpers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { eachSequential } from '../../src/core/sequential.js';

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

/**
 * Writes unique files, zips them, extracts, and verifies contents.
 *
 * @param files - Generated file entries.
 * @returns Resolves when the round trip succeeds.
 */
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
    {
      archive: 'archive.zip',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await verifyZipOutput(root, unique);
};

describe('ZIP roundtrip property', (): void => {
  it(
    'preserves arbitrary file contents',
    async (): Promise<void> => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({ body: fc.string({ maxLength: magic500 }), name: fc.integer({ max: magic1000, min: magic0 }) }),
            { maxLength: magic3, minLength: magic1 },
          ),
          verifyZipRoundtrip,
        ),
        { numRuns: magic15, seed: magic42 },
      );
    },
    magic120000,
  );
});
