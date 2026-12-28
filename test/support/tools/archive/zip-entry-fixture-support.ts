import * as path from 'node:path';
import * as yauzl from 'yauzl';
import type { ArchiveFixture } from './archive-fixture.js';
import { BufferZipOpener } from '@/core/archive/zip/buffer-zip-opener.js';
import type { PlannedZipEntry } from '@/core/archive/zip/planned-zip-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipContents } from '@/core/archive/zip/zip-contents.js';
import { ZipEntryPlanner } from '@/core/archive/zip/zip-entry-planner.js';
import type { ZipOverwriteOptions } from '@/core/archive/zip/zip-overwrite-options.js';
import { ZipOverwritePolicy } from '@/core/archive/zip/zip-overwrite-policy.js';
import { ZipTool } from '@/tools/zip-tool.js';

const mutableEntry = (entry: Ro<yauzl.Entry>): yauzl.Entry => {
  const raw: yauzl.Entry = new yauzl.Entry();
  Object.assign(raw, entry);
  return raw;
};

const createEntry = async (
  fixture: Ro<ArchiveFixture>,
): Promise<{ readonly entry: yauzl.Entry; readonly zip: Ro<ZipContents> }> => {
  await fixture.write('a.txt', 'alpha\n');
  await fixture.invoke(new ZipTool(), { archive: 'a.zip', paths: ['a.txt'] });
  const zip: ZipContents = await new BufferZipOpener().open(await fixture.readBytes('a.zip'));
  const stored: Ro<yauzl.Entry> | undefined = zip.entries.at(ZERO);
  if (typeof stored === 'undefined') {
    throw new Error('missing zip entry');
  }
  return {
    entry: mutableEntry(stored),
    zip,
  };
};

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

/** ZIP extraction planning fixtures and entry helpers for archive tests. */
export const zipEntryFixtureSupport = {
  createEntry,
  plan,
  skip,
};
