import * as path from 'node:path';
import { expect, it } from 'vitest';
import { archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { BufferZipOpener } from '@/tools/shared/zip/open-zip.js';
import { ValidateZipEntryOpener } from '@/tools/shared/zip/open-zip-entry.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import { ZipEntryPlanner } from '@/tools/shared/zip/plan-zip-entries.js';
import { ZipOverwritePolicy } from '@/tools/shared/zip/zip-overwrite-policy.js';
import { ZipTool } from '@/tools/zip-tool.js';

const OCTAL_755 = 0o755;
const OCTAL_644 = 0o644;

it('skips planned paths when noOverwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const policy = new ZipOverwritePolicy();
    const plannedPath = path.join(fixture.root, 'planned.txt');
    const planned = new Set([plannedPath]);
    const skipped = await policy.shouldSkip(
      fixture.ctx,
      { noOverwrite: true },
      plannedPath,
      planned,
    );
    expect(skipped).toBe(true);
  });
});

it('skips existing paths and keeps absent paths when noOverwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const policy = new ZipOverwritePolicy();
    await fixture.write('exists.txt', 'x');
    const existing = path.join(fixture.root, 'exists.txt');
    const skipped = await policy.shouldSkip(
      fixture.ctx,
      { noOverwrite: true },
      existing,
      new Set(),
    );
    expect(skipped).toBe(true);
    const absent = path.join(fixture.root, 'absent.txt');
    const kept = await policy.shouldSkip(
      fixture.ctx,
      { noOverwrite: true },
      absent,
      new Set(),
    );
    expect(kept).toBe(false);
  });
});

it('rejects existing zip paths unless overwrite is set', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const policy = new ZipOverwritePolicy();
    await fixture.write('exists.txt', 'x');
    const existing = path.join(fixture.root, 'exists.txt');
    await expect(policy.shouldSkip(
      fixture.ctx,
      {},
      existing,
      new Set(),
    ))
      .rejects.toMatchObject({ code: 'exists' });
    const forced = await policy.shouldSkip(
      fixture.ctx,
      { overwrite: true },
      existing,
      new Set(),
    );
    expect(forced).toBe(false);
  });
});

it('plans zip directory entries with default modes', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'a.zip', paths: ['a.txt'] });
    const opened = await new BufferZipOpener().open(await fixture.readBytes('a.zip'));
    const entry = opened.entries.at(ZERO);
    if (typeof entry === 'undefined') {
      throw new Error('missing zip entry');
    }
    entry.fileName = 'dir/';
    entry.externalFileAttributes = ZERO;
    const planner = new ZipEntryPlanner();
    const input = { noOverwrite: false, overwrite: false };
    const plans = await planner.plan(
      fixture.ctx,
      { entries: [entry], file: opened.file },
      input,
      fixture.root,
    );
    const [directory] = plans;
    expect(directory).toMatchObject({ kind: 'directory', mode: OCTAL_755 });
  });
});

it('plans zip file entries and skips empty names', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'a.zip', paths: ['a.txt'] });
    const opened = await new BufferZipOpener().open(await fixture.readBytes('a.zip'));
    const entry = opened.entries.at(ZERO);
    if (typeof entry === 'undefined') {
      throw new Error('missing zip entry');
    }
    const planner = new ZipEntryPlanner();
    const input = { noOverwrite: false, overwrite: false };
    entry.externalFileAttributes = ZERO;
    entry.fileName = 'plain.txt';
    const plans = await planner.plan(
      fixture.ctx,
      { entries: [entry], file: opened.file },
      input,
      fixture.root,
    );
    expect(plans.at(ZERO)).toMatchObject({ kind: 'file', mode: OCTAL_644 });
    entry.fileName = '';
    const none = await planner.plan(
      fixture.ctx,
      { entries: [entry], file: opened.file },
      input,
      fixture.root,
    );
    expect(none).toEqual([]);
  });
});

it('rejects non-entry values and invalid zip bytes', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'a.zip', paths: ['a.txt'] });
    const opened = await new BufferZipOpener().open(await fixture.readBytes('a.zip'));
    const entry = opened.entries.at(ZERO);
    if (typeof entry === 'undefined') {
      throw new Error('missing zip entry');
    }
    const opener = new ValidateZipEntryOpener();
    Object.setPrototypeOf(entry, null);
    await expect(opener.open(opened.file, entry))
      .rejects.toMatchObject({ code: 'archive' });
    await expect(new BufferZipOpener().open(Buffer.from('not a zip')))
      .rejects.toMatchObject({ code: 'io' });
  });
});
