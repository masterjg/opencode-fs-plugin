import { archiveBefore, archiveCheck } from './edge-errno-archive-actions.js';
import {
  diffBefore,
  diffCheck,
  duBefore,
  duCheck,
  findBefore,
} from './edge-errno-actions.js';
import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { seeded, setup } from './edge-support.js';
import type { BeforeHook } from '../case-builder.js';
import { defineFixtureSuite } from './edge-suite.js';

const errnoBeforeA: readonly BeforeHook[] = [
  archiveBefore,
  seeded({ loop: { symlink: 'loop' }, src: 'x' }),
  seeded({ dir: null }),
  diffBefore,
];
const errnoBeforeB: readonly BeforeHook[] = [
  duBefore,
  findBefore,
  seeded({ owned: 'x' }),
];

const Q1: unknown = fixtureSuite('tool errno coverage', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      archive: 'nested.ar',
      mode: 'create',
      paths: ['a\\b'],
    },
    name: 'maps archive read, member and extraction failures',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: ONE, error: 'access' }),
    input: {
      archive: true,
      destination: 'copy',
      sources: ['loop'],
    },
    name: 'rethrows a non-missing symlink referent error',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: TWO, error: 'not-file' }),
    input: { input: 'dir', output: 'out.bin' },
    name: 'maps a directory input read failure',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: THREE, check: ONE }),
    input: {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    name: 'maps an unreadable diff input and reports one-sided entries',
    tool: 'diff',
  },
  {
    expect: stateExpect({ before: FOUR, check: TWO }),
    input: {
      follow: true,
      oneFileSystem: true,
      paths: ['.'],
    },
    name: 'dedupes hard links and stays on one filesystem',
    tool: 'du',
  },
  {
    expect: stateExpect({ before: FIVE, metadata: { found: hookValue(ZERO) } }),
    input: { paths: ['.'], type: 'l' },
    name: 'covers default paths, shallow roots and special file types',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: SIX, error: 'access' }),
    input: { paths: ['owned'], uid: hookValue(ONE) },
    name: 'maps an ownership change failure',
    tool: 'chown',
  },
]);
defineFixtureSuite(Q1, {
  ...{ before: [...errnoBeforeA, ...errnoBeforeB], check: [...[archiveCheck, diffCheck], duCheck] },
  ...{ setup, values: [ONE, ZERO] },
});
