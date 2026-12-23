import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  type Fixture,
  seed,
  seeded,
  setup,
} from './edge-support.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey121,
  namedKey122,
  namedKey144,
  namedKey145,
  namedKey71,
  namedKey75,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffCheck } from './edge-diff-actions.js';
import { diffTool } from '../../src/tools/diff.js';

type CaseTable = readonly ToolCase[];

const DIFF_FIXTURE: Readonly<Record<string, Fixture>> = {
  bin1: Buffer.from([magic0, magic1]),
  bin2: Buffer.from([magic0, magic2]),
  case1: 'ABC',
  case2: 'abc',
  [namedKey121]: 'one\n',
  [namedKey122]: null,
  [namedKey144]: 'two\n',
  [namedKey145]: 'not a dir',
  single: 'x',
};

/** Diff table. */
const DIFF_CASES: CaseTable = [
  toolCase(
    'covers directories, ignores, binary and brief modes',
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seed(root, DIFF_FIXTURE),
      check: diffCheck,
    },
  ),
  toolCase(
    'covers excluded directory names',
    diffTool,
    {
      exclude: ['*.log'],
      left: 'a',
      recursive: true,
      right: 'b',
    },
    {
      before: seeded({ [namedKey71]: 'a', [namedKey75]: 'b' }),
      stdoutEquals: '',
    },
  ),
];

defineToolCases(
  'diff edge cases',
  setup,
  DIFF_CASES,
);
