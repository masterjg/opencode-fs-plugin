import {
  NUMBER_1005,
  NUMBER_1023,
  NUMBER_16877,
  NUMBER_3072,
  NUMBER_3565,
} from '../numbers.js';
import { OCTAL_700, OCTAL_755 } from '../../src/core/numbers-base.js';
import { withProperty } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';

export const ARCHIVE_STEP_1: unknown[] = [
  'symlink',
  'archive-link',
  withProperty('$outsideFile', true),
];
export const ARCHIVE_STEP_2: unknown[] = [
  'cpio',
  'dir.cpio',
  [
    {
      directory: true,
      mode: NUMBER_16877,
      name: 'dir',
    },
  ],
];
export const ARCHIVE_STEP_3: unknown[] = ['mkdir', 'out'];
export const ARCHIVE_STEP_4: unknown[] = ['abort'];
export const ARCHIVE_STEP_5: unknown[] = ['mkdir', 'dir/sub'];
export const ARCHIVE_STEP_6: unknown[] = [
  'write',
  'dir/sub/file',
  'nested',
];
export const ARCHIVE_STEP_7: unknown[] = [
  'trap',
  'dir',
  withProperty('$outside', ''),
];
export const ARCHIVE_STEP_8: unknown[] = ['expectOutsideOriginal'];
export const ARCHIVE_STEP_9: unknown[] = [
  'dirLink',
  'out',
  withProperty('$outside', ''),
];
export const ARCHIVE_STEP_10: unknown[] = ['expectMissing', withProperty('$outside', 'dir/file')];
export const ARCHIVE_STEP_11: unknown[] = ['remove', 'out'];
export const ARCHIVE_STEP_12: unknown[] = [
  'dirLink',
  'out/dir',
  withProperty('$outside', ''),
];
export const ARCHIVE_STEP_13: unknown[] = ['expectMissing', withProperty('$outside', 'file')];
export const ARCHIVE_STEP_14: unknown[] = ['expectMissing', 'out/link'];
export const ARCHIVE_STEP_15: unknown[] = ['expectMissing', withProperty('$outside', 'pwn')];
export const ARCHIVE_STEP_16: unknown[] = [
  'symlink',
  'secret',
  withProperty('$outsideFile', true),
];
export const ARCHIVE_STEP_17: unknown[] = ['mkdir', 'left'];
export const ARCHIVE_STEP_18: unknown[] = ['mkdir', 'right'];
export const ARCHIVE_STEP_19: unknown[] = [
  'write',
  'a',
  'a',
];
export const ARCHIVE_STEP_20: unknown[] = [
  'write',
  'b',
  'b',
];
export const ARCHIVE_STEP_21: unknown[] = ['expectMissing', 'out/a'];
export const ARCHIVE_STEP_22: unknown[] = ['expectMissing', 'out/b'];
export const ARCHIVE_STEP_23: unknown[] = [
  'symlink',
  'out/file',
  withProperty('$outsideFile', true),
];
export const ARCHIVE_STEP_24: unknown[] = ['expectNoRequest', 'out/file'];
export const ARCHIVE_STEP_25: unknown[] = [
  'expectLink',
  'out/file',
  true,
];
export const ARCHIVE_STEP_26: unknown[] = [
  'expectReadDir',
  withProperty('$outside', ''),
  ['target.txt'],
];
export const ARCHIVE_STEP_27: unknown[] = ['mkdir', 'dir'];
export const ARCHIVE_STEP_28: unknown[] = [
  'expectLink',
  'out/dir',
  true,
];
export const ARCHIVE_STEP_29: unknown[] = [
  'write',
  'setuid',
  '#!/bin/sh\n',
];
export const ARCHIVE_STEP_30: unknown[] = [
  'chmod',
  'setuid',
  NUMBER_3565,
];
export const ARCHIVE_STEP_31: unknown[] = [
  'expectSpecial',
  'setuid',
  NUMBER_3072,
];
export const ARCHIVE_STEP_32: unknown[] = [
  'expectSpecial',
  'out/setuid',
  ZERO,
];
export const ARCHIVE_STEP_33: unknown[] = [
  'expectFile',
  'out/setuid',
  '#!/bin/sh\n',
];
export const ARCHIVE_STEP_34: unknown[] = [
  'trap',
  'sub',
  withProperty('$outside', ''),
];
export const ARCHIVE_STEP_35: unknown[] = [
  'expectMode',
  'out/d',
  OCTAL_755,
];
export const ARCHIVE_STEP_36: unknown[] = [
  'expectFile',
  withProperty('$outside', 'target.txt'),
  'outside-original',
];
export const ARCHIVE_STEP_37: unknown[] = ['mkdir', 'src/private'];
export const ARCHIVE_STEP_38: unknown[] = ['mkdir', 'src/sticky'];
export const ARCHIVE_STEP_39: unknown[] = [
  'write',
  'src/private/only-owner',
  'x',
];
export const ARCHIVE_STEP_40: unknown[] = [
  'write',
  'src/sticky/shared',
  'x',
];
export const ARCHIVE_STEP_41: unknown[] = [
  'chmod',
  'src/private',
  OCTAL_700,
];
export const ARCHIVE_STEP_42: unknown[] = [
  'chmod',
  'src/sticky',
  NUMBER_1023,
];
export const ARCHIVE_STEP_43: unknown[] = [
  'expectMode',
  'out/src/private',
  OCTAL_700,
];
export const ARCHIVE_STEP_44: unknown[] = [
  'expectMode',
  'out/src/sticky',
  NUMBER_1005,
];
export const ARCHIVE_STEP_45: unknown[] = [
  'expectFile',
  'out/src/private/only-owner',
  'x',
];
export const ARCHIVE_STEP_46: unknown[] = [
  'expectFile',
  'out/src/sticky/shared',
  'x',
];
