import { expect, it } from 'vitest';
import { fileTypeDetectorFixtures } from '@support/fs/file-type-detector-fixtures.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { KIBIBYTE } from '@/core/support/numbers/values/kibibyte.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('detects empty, magic, and tar files', (): void => {
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.alloc(ZERO))).toEqual({
    description: 'empty',
    mime: 'inode/x-empty',
  });
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.from('89504e470d0a1a0a', 'hex'))).toEqual({
    description: 'PNG image data',
    mime: 'image/png',
  });
  const tar: Buffer = Buffer.alloc(KIBIBYTE);
  const offset: number = KIBIBYTE / FOUR;
  tar.write(
    'ustar',
    offset + ONE,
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
    fileTypeDetectorFixtures.detector.detect(Buffer.alloc(KIBIBYTE, 'a')),
  ).toEqual(fileTypeDetectorFixtures.ascii);
  expect(fileTypeDetectorFixtures.detector.detect(Buffer.from('héllo'))).toEqual({
    description: 'UTF-8 Unicode text',
    mime: 'text/plain; charset=utf-8',
  });
});
