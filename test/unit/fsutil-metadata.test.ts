import {
  describe,
  it,
} from 'vitest';
import {
  type Group,
  runCase,
} from './fsutil-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { ID_RESOLUTION } from './fsutil-metadata-id.js';
import { METADATA_HELPERS } from './fsutil-metadata-cases.js';

const GROUPS: readonly Group[] = [
  { cases: ID_RESOLUTION, name: 'fsutil id resolution' },
  { cases: METADATA_HELPERS, name: 'fsutil metadata helpers' },
];

describe.each(GROUPS)('$name', (group: DeepReadonly<Group>): void => {
  for (const [name, run] of group.cases) {
    it(name, async (): Promise<void> => await runCase(run));
  }
});
