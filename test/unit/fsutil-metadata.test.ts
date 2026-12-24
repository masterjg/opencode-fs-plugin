import { defineGroups, type Group } from './fsutil-support.js';
import { ID_RESOLUTION } from './fsutil-metadata-id.js';
import { METADATA_HELPERS } from './fsutil-metadata-cases.js';

const GROUPS: readonly Group[] = [
  { cases: ID_RESOLUTION, name: 'fsutil id resolution' },
  { cases: METADATA_HELPERS, name: 'fsutil metadata helpers' },
];

defineGroups(GROUPS);
