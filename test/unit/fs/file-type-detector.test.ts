import { expect, it } from 'vitest';
import { ByteUnits } from '@/core/support/byte-units.js';
import { fileTypeDetectorFixtures } from '@support/fs/file-type-detector-fixtures.js';

const EMPTY_INPUT_BYTES = 0;
const TAR_MAGIC_OFFSET = 257;

it('detects empty, magic, and tar files', (): void => {
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.alloc(EMPTY_INPUT_BYTES))).toEqual({
    description: 'empty',
    mime: 'inode/x-empty',
  });
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.from('89504e470d0a1a0a', 'hex'))).toEqual({
    description: 'PNG image data',
    mime: 'image/png',
  });
  const tar: Buffer = Buffer.alloc(ByteUnits.bytesPerKibibyte);
  tar.write(
    'ustar',
    TAR_MAGIC_OFFSET,
    'latin1',
  );
  expect(fileTypeDetectorFixtures.detector.detect(tar)).toEqual({
    description: 'POSIX tar archive',
    mime: 'application/x-tar',
  });
});

it('falls back to binary, ASCII, and UTF-8 text detection', (): void => {
  expect(
    fileTypeDetectorFixtures.detector.detect(Buffer.from('010002', 'hex')),
  ).toEqual(fileTypeDetectorFixtures.data);
  expect(
    fileTypeDetectorFixtures.detector.detect(Buffer.from('ff', 'hex')),
  ).toEqual(fileTypeDetectorFixtures.data);
  expect(
    fileTypeDetectorFixtures.detector.detect(Buffer.from('hello')),
  ).toEqual(fileTypeDetectorFixtures.ascii);
  expect(
    fileTypeDetectorFixtures.detector.detect(Buffer.alloc(ByteUnits.bytesPerKibibyte, 'a')),
  ).toEqual(fileTypeDetectorFixtures.ascii);
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.from('héllo'))).toEqual({
    description: 'UTF-8 Unicode text',
    mime: 'text/plain; charset=utf-8',
  });
});
