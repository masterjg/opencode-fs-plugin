import * as path from 'node:path';
import * as yauzl from 'yauzl';
import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import { BufferZipOpener } from '@/core/archive/zip/reading/buffer-zip-opener.js';
import type { PlannedZipEntry } from '@/core/archive/zip/writing/planned-zip-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';
import { EntryPlanner as ZipEntryPlanner } from '@/core/archive/zip/writing/entries/entry-planner.js';
import type { OverwriteOptions as ZipOverwriteOptions } from '@/core/archive/zip/writing/overwrite-options.js';
import { OverwritePolicy as ZipOverwritePolicy } from '@/core/archive/zip/writing/overwrite-policy.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

/**
 * Handles the mutable entry operation.
 *
 * @param entry The entry input.
 * @returns The resulting value.
 */
const mutableEntry = (entry: Ro<yauzl.Entry>): yauzl.Entry => {
  const raw: yauzl.Entry = new yauzl.Entry();
  Object.assign(raw, entry);
  return raw;
};

/**
 * Creates the entry.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const createEntry = async (
  fixture: Ro<ArchiveFixture>,
): Promise<{ readonly entry: yauzl.Entry; readonly zip: Ro<ZipContents> }> => {
  await fixture.write('a.txt', 'alpha\n');
  await fixture.invoke(new ZipTool(), { archive: 'a.zip', paths: ['a.txt'] });
  const zip: ZipContents = await new BufferZipOpener().open(await fixture.readBytes('a.zip'));
  const stored: Ro<yauzl.Entry> | undefined = zip.entries.at(SequenceIndexes.first);
  if (typeof stored === 'undefined') {
    throw new Error('missing zip entry');
  }
  return {
    entry: mutableEntry(stored),
    zip,
  };
};

/**
 * Handles the plan operation.
 *
 * @param fixture The fixture input.
 * @param zip The zip input.
 * @param entries The entries input.
 * @param input The input argument.
 * @returns The resulting value.
 */
const plan = async (
  fixture: Ro<ArchiveFixture>,
  zip: Ro<ZipContents>,
  entries: readonly Ro<yauzl.Entry>[],
  input: Ro<ZipOverwriteOptions>,
): Promise<PlannedZipEntry[]> => await new ZipEntryPlanner().plan(
  fixture.ctx,
  { entries, file: zip.file },
  input,
  fixture.root,
);

/**
 * Handles the skip operation.
 *
 * @param fixture The fixture input.
 * @param flags The flags input.
 * @param relative The relative input.
 * @param planned The planned input.
 * @returns The resulting value.
 */
const skip = async (
  fixture: Ro<ArchiveFixture>,
  flags: Ro<ZipOverwriteOptions>,
  relative: string,
  planned: readonly string[] = [],
): Promise<boolean> => await new ZipOverwritePolicy().shouldSkip(
  fixture.ctx,
  flags,
  path.join(fixture.root, relative),
  new Set<string>(planned),
);

/**
 * ZIP extraction planning fixtures and entry helpers for archive tests.
 */
export const zipEntryFixtureSupport = {
  createEntry,
  plan,
  skip,
};
