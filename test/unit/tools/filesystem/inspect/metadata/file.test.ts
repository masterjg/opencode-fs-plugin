import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ByteUnits } from '@/core/support/byte-units.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { FileTool } from '@/tools/filesystem/inspect/file-tool.js';
import { fileTypeDetectorFixtures } from '@support/fs/file-type-detector-fixtures.js';
import { MagicFileMatcher } from '@/tools/filesystem/inspect/file/magic-file-matcher.js';
import { readToolSupport } from '@support/tools/filesystem/read-tool-support.js';
import { TarFileMatcher } from '@/tools/filesystem/inspect/file/tar-file-matcher.js';

const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
const FOURTH_KIBIBYTE_DIVISOR = 4;
const FOURTH_KIBIBYTE = ByteUnits.bytesPerKibibyte / FOURTH_KIBIBYTE_DIVISOR;
const USTAR_MAGIC_OFFSET_DELTA = 1;
const TAR_USTAR_OFFSET = FOURTH_KIBIBYTE + USTAR_MAGIC_OFFSET_DELTA;
const EXPECTED_FILE_COUNT = 2;

it('exposes file tool metadata and schema', (): void => {
  const tool = new FileTool();
  expect(tool.name).toBe('file');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('Identify file types by content magic');
  expect(tool.schema).toMatchObject({ additionalProperties: false, type: 'object' });
});

it('identifies descriptions and mime types', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    await fixture.write('note.txt', 'hello');
    await fixture.runtime.fs.writeFile(path.join(fixture.root, 'image.png'), PNG_BYTES);
    const result = await new FileTool().run(fixture.ctx, {
      paths: ['note.txt', 'image.png'],
    }, {});
    const expected = new BufferResultFactory().text(
      'note.txt: ASCII text\nimage.png: PNG image data\n',
      { files: EXPECTED_FILE_COUNT },
    );
    expect(result).toEqual(expected);
    const mime = await new FileTool().run(fixture.ctx, {
      mime: true,
      paths: ['note.txt'],
    }, {});
    expect(mime.stdout.toString('utf8')).toBe('note.txt: text/plain\n');
  });
});

it('detects tar archives and empty files', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    const archive = Buffer.alloc(ByteUnits.bytesPerKibibyte);
    archive.write(
      'ustar',
      TAR_USTAR_OFFSET,
      'latin1',
    );
    await fixture.runtime.fs.writeFile(path.join(fixture.root, 'archive.tar'), archive);
    await fixture.write('empty.bin', '');
    const result = await new FileTool().run(fixture.ctx, {
      paths: ['archive.tar', 'empty.bin'],
    }, {});
    expect(result.stdout.toString('utf8')).toBe(
      'archive.tar: POSIX tar archive\nempty.bin: empty\n',
    );
  });
});

it('matches magic and tar signatures through the shared detector', (): void => {
  const { detector } = fileTypeDetectorFixtures;
  const magic = new MagicFileMatcher(detector);
  const tar = new TarFileMatcher(detector);
  expect(magic.match(PNG_BYTES)).toEqual({
    description: 'PNG image data',
    mime: 'image/png',
  });
  expect(magic.match(Buffer.from('hello'))).toBeUndefined();
  const archive = Buffer.alloc(ByteUnits.bytesPerKibibyte);
  archive.write(
    'ustar',
    TAR_USTAR_OFFSET,
    'latin1',
  );
  expect(tar.match(archive)).toEqual({
    description: 'POSIX tar archive',
    mime: 'application/x-tar',
  });
  expect(tar.match(Buffer.from('hello'))).toBeUndefined();
});

it('produces an empty line for an empty path list', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    const result = await new FileTool().run(
      fixture.ctx,
      { paths: [] },
      {},
    );
    expect(result.stdout.toString('utf8')).toBe('\n');
    expect(result.metadata).toEqual({ files: CollectionSizes.empty });
  });
});
