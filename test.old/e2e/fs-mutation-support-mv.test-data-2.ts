import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';

export const Q2: unknown = {
  rows: [
    {
      before: ZERO,
      code: 'invalid',
      input: { destination: 'target', sources: ['link'] },
      name: 'rejects moving a symlink onto its referent',
      spec: 'mv',
      verify: ZERO,
    },
    {
      before: ONE,
      code: 'not-empty',
      input: {
        destination: 'dest',
        force: true,
        sources: ['source'],
      },
      name: 'fails instead of deleting a nonempty destination directory',
      spec: 'mv',
      verify: ONE,
    },
    {
      before: TWO,
      code: 'invalid',
      input: { destination: 'destlink', sources: ['source'] },
      name: 'refuses a cross-device move onto a destination symlink',
      spec: 'mv',
      verify: TWO,
    },
    {
      before: THREE,
      code: 'cross-device',
      input: {
        destination: 'dest',
        noClobber: true,
        sources: ['source'],
      },
      name: 'keeps the source when a cross-device noClobber destination appears during the move',
      spec: 'mv',
      verify: THREE,
    },
    {
      before: FOUR,
      code: 'cross-device',
      contains: 'partial destination',
      input: {
        destination: 'dest',
        sources: ['src'],
        update: true,
      },
      name: 'keeps a source when a cross-device update skips a nested entry',
      spec: 'mv',
      verify: FOUR,
    },
    {
      before: FIVE,
      code: 'invalid',
      input: { destination: 'src/moved', sources: ['src'] },
      name: 'refuses a destination under the source directory before any fallback',
      spec: 'mv',
      verify: FIVE,
    },
  ],
  title: 'mv destination hardening',
};
