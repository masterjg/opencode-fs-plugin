import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { BufferZipOpener } from '@/core/archive/zip/reading/buffer-zip-opener.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { ValidateZipEntryOpener } from '@/core/archive/zip/reading/validate-zip-entry-opener.js';
import { zipEntryFixtureSupport } from '@support/tools/archive/zip-entry-fixture-support.js';

const EXPECTED_DIRECTORY_MODE = 0o755;
const EXPECTED_FILE_MODE = 0o644;
const NO_FILE_ATTRIBUTES = 0;
const POLICY_INPUT = { noOverwrite: false, overwrite: false };

it('skips planned paths when noOverwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const planned = [path.join(fixture.root, 'planned.txt')];
    const skipped = await zipEntryFixtureSupport.skip(
      fixture,
      { noOverwrite: true },
      'planned.txt',
      planned,
    );
    expect(skipped).toBe(true);
  });
});

it('skips existing paths and keeps absent paths when noOverwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('exists.txt', 'x');
    expect(await zipEntryFixtureSupport.skip(
      fixture,
      { noOverwrite: true },
      'exists.txt',
    )).toBe(true);
    expect(await zipEntryFixtureSupport.skip(
      fixture,
      { noOverwrite: true },
      'absent.txt',
    )).toBe(false);
  });
});

it('rejects existing zip paths unless overwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('exists.txt', 'x');
    await expect(zipEntryFixtureSupport.skip(
      fixture,
      {},
      'exists.txt',
    ))
      .rejects.toMatchObject({ code: 'exists' });
    expect(await zipEntryFixtureSupport.skip(
      fixture,
      { overwrite: true },
      'exists.txt',
    ))
      .toBe(false);
  });
});

it('plans zip directory entries with default modes', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const { entry, zip } = await zipEntryFixtureSupport.createEntry(fixture);
    entry.fileName = 'dir/';
    entry.externalFileAttributes = NO_FILE_ATTRIBUTES;
    const plans = await zipEntryFixtureSupport.plan(
      fixture,
      zip,
      [entry],
      POLICY_INPUT,
    );
    const [directory] = plans;
    expect(directory).toMatchObject({ kind: 'directory', mode: EXPECTED_DIRECTORY_MODE });
  });
});

it('plans zip file entries and skips empty names', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const { entry, zip } = await zipEntryFixtureSupport.createEntry(fixture);
    entry.externalFileAttributes = NO_FILE_ATTRIBUTES;
    entry.fileName = 'plain.txt';
    const plans = await zipEntryFixtureSupport.plan(
      fixture,
      zip,
      [entry],
      POLICY_INPUT,
    );
    expect(plans.at(SequenceIndexes.first)).toMatchObject({ kind: 'file', mode: EXPECTED_FILE_MODE });
    entry.fileName = '';
    expect(await zipEntryFixtureSupport.plan(
      fixture,
      zip,
      [entry],
      POLICY_INPUT,
    )).toEqual([]);
  });
});

it('rejects non-entry values and invalid zip bytes', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const { entry, zip } = await zipEntryFixtureSupport.createEntry(fixture);
    const opener = new ValidateZipEntryOpener();
    Object.setPrototypeOf(entry, null);
    await expect(opener.open(zip.file, entry))
      .rejects.toMatchObject({ code: 'archive' });
    await expect(new BufferZipOpener().open(Buffer.from('not a zip')))
      .rejects.toMatchObject({ code: 'io' });
  });
});
