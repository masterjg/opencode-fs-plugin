import { defineGroups, type Group } from './fsutil-support.js';
import { COPY_CASES } from './fsutil-copy-cases.js';
import { COPY_ERROR_CASES } from './fsutil-copy-error-cases.js';
import { WALK_CASES } from './fsutil-walk-cases.js';

const GROUPS: readonly Group[] = [
  { cases: [
    ...WALK_CASES,
    ...COPY_CASES,
    ...COPY_ERROR_CASES,
  ], name: 'fsutil walk and copy' },
];

defineGroups(GROUPS);
