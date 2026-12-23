import {
  describe,
  it,
} from 'vitest';
import {
  type Group,
  runCase,
} from './fsutil-support.js';
import { COPY_CASES } from './fsutil-copy-cases.js';
import { COPY_ERROR_CASES } from './fsutil-copy-error-cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { WALK_CASES } from './fsutil-walk-cases.js';

const WALK_AND_COPY = [
  ...WALK_CASES,
  ...COPY_CASES,
  ...COPY_ERROR_CASES,
];

const GROUPS: readonly Group[] = [{ cases: WALK_AND_COPY, name: 'fsutil walk and copy' }];

describe.each(GROUPS)('$name', (group: DeepReadonly<Group>): void => {
  for (const [name, run] of group.cases) {
    it(name, async (): Promise<void> => await runCase(run));
  }
});
