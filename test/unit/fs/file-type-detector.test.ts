import {
  ASCII_TYPE,
  DATA_TYPE,
  detector,
} from '../../support/fs/file-type-detector-fixtures.js';
import { expect, it } from 'vitest';
import { FOUR } from '@/core/support/numbers/four.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('detects empty, magic, and tar files', (): void => {
  expect(detector.detect(Buffer.alloc(ZERO))).toEqual({ description: 'empty', mime: 'inode/x-empty' });
  expect(detector.detect(Buffer.from('89504e470d0a1a0a', 'hex'))).toEqual({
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
  expect(detector.detect(tar)).toEqual({ description: 'POSIX tar archive', mime: 'application/x-tar' });
});

it('falls back to binary, ASCII, and UTF-8 text detection', (): void => {
  expect(detector.detect(Buffer.from('010002', 'hex'))).toEqual(DATA_TYPE);
  expect(detector.detect(Buffer.from('ff', 'hex'))).toEqual(DATA_TYPE);
  expect(detector.detect(Buffer.from('hello'))).toEqual(ASCII_TYPE);
  expect(detector.detect(Buffer.alloc(KIBIBYTE, 'a'))).toEqual(ASCII_TYPE);
  expect(detector.detect(Buffer.from('héllo'))).toEqual({
    description: 'UTF-8 Unicode text',
    mime: 'text/plain; charset=utf-8',
  });
});
