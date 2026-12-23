import * as support from './archive-security-support-api.js';
import {
  checkCpio,
  cpioOffset,
} from './archive-security-support-decoder-actions.js';
import {
  magic0,
  magic0x30,
  magic1,
  magic11,
  magic110,
  magic14,
  magic6,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

const badFieldTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.cpioRejected(
    root,
    sb,
    'bad-field.cpio',
    support.patched(
      support.GNU_HEX_CPIO,
      magic14,
      'zzzzzzzz',
    ),
  );
};

type Patch = readonly [
  string,
  number,
  string,
];

const fieldPatches = (): readonly Patch[] => [
  [
    'bad-mode.cpio',
    magic14,
    '00000001',
  ],
  [
    'zero-mode.cpio',
    magic14,
    '00000000',
  ],
  [
    'bad-size.cpio',
    cpioOffset(magic6),
    'ffffffff',
  ],
  [
    'bad-name-size.cpio',
    cpioOffset(magic11),
    '00000000',
  ],
];

const patchTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await eachSequential(fieldPatches(), async ([
    name,
    offset,
    value,
  ]): Promise<void> => {
    await support.cpioRejected(
      root,
      sb,
      name,
      support.patched(
        support.GNU_HEX_CPIO,
        offset,
        value,
      ),
    );
  });
};

const unpaddedTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.cpioRejected(
    root,
    sb,
    'unpadded.cpio',
    support.newcEntry('file', Buffer.from('abc')).subarray(magic0, -magic1),
  );
  await support.cpioRejected(
    root,
    sb,
    'trailing-junk.cpio',
    Buffer.concat([Buffer.from(support.GNU_HEX_CPIO), Buffer.from('x')]),
  );
};

const zeroedNamesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const zeroed: Buffer = support.patched(
    Buffer.alloc(magic110, magic0x30),
    magic0,
    '070701',
  );
  await support.cpioRejected(
    root,
    sb,
    'empty-bad-name.cpio',
    zeroed,
  );
  await support.cpioRejected(
    root,
    sb,
    'empty-hex-name.cpio',
    support.patched(
      zeroed,
      cpioOffset(magic11),
      'ffffffff',
    ),
  );
};

/** Tests a GNU-compatible hexadecimal newc fixture and invalid fields. */
export const gnuFixtureTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'gnu.cpio',
    support.GNU_HEX_CPIO,
  );
  await checkCpio(
    { root, sb },
    {
      archive: 'gnu.cpio',
      content: 'hi\n',
      listText: 'hello.txt\n',
      member: 'hello.txt',
    },
  );
  await badFieldTest(fixture);
  await patchTest(fixture);
  await unpaddedTest(fixture);
  await zeroedNamesTest(fixture);
};

