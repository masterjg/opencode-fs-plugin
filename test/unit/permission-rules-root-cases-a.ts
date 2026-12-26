import {
  ALLOW,
  permissionRule,
  type RootCase,
} from './permission-rules-cases.js';

/** Root translation cases covering extraction, actions, and merging. */
export const ROOT_CASES_A: readonly RootCase[] = [
  {
    expected: ['/'],
    name: 'allow all resources',
    rules: [permissionRule(ALLOW, '*')],
  },
  {
    expected: ['/'],
    name: 'allow the rooted double-star subtree',
    rules: [permissionRule(ALLOW, '/**')],
  },
  {
    expected: ['/'],
    name: 'allow the rooted star subtree',
    rules: [permissionRule(ALLOW, '/*')],
  },
  {
    expected: ['ROOT/work'],
    name: 'allow a subtree double-star',
    rules: [permissionRule(ALLOW, 'ROOT/work/**')],
  },
  {
    expected: ['ROOT/work'],
    name: 'allow a subtree star',
    rules: [permissionRule(ALLOW, 'ROOT/work/*')],
  },
  {
    expected: [],
    name: 'skip a trailing slash before the wildcard',
    rules: [permissionRule(ALLOW, 'ROOT/work//**')],
  },
  {
    expected: [],
    name: 'skip a plain path without a subtree wildcard',
    rules: [permissionRule(ALLOW, 'ROOT/work')],
  },
  {
    expected: [],
    name: 'skip a mid-path double-star glob',
    rules: [permissionRule(ALLOW, 'ROOT/*/cache/**')],
  },
  {
    expected: [],
    name: 'skip a mid-path question glob',
    rules: [permissionRule(ALLOW, 'ROOT/?/cache/**')],
  },
  {
    expected: [],
    name: 'skip a doubled root slash',
    rules: [permissionRule(ALLOW, '//**')],
  },
  {
    expected: [],
    name: 'skip a relative path',
    rules: [permissionRule(ALLOW, 'tmp/**')],
  },
  {
    expected: ['ROOT/a'],
    name: 'match the action with a star wildcard',
    rules: [
      permissionRule(
        ALLOW,
        'ROOT/a/**',
        'external_*',
      ),
    ],
  },
  {
    expected: ['ROOT/b'],
    name: 'match the action with a question wildcard',
    rules: [
      permissionRule(
        ALLOW,
        'ROOT/b/**',
        'external_direct?ry',
      ),
    ],
  },
  {
    expected: [],
    name: 'skip other actions',
    rules: [
      permissionRule(
        ALLOW,
        'ROOT/a/**',
        'fs_command',
      ),
      permissionRule(
        ALLOW,
        'ROOT/b/**',
        'external.directory*',
      ),
    ],
  },
  {
    expected: [
      'ROOT/b',
      'ROOT/work',
    ],
    name: 'sort and merge roots while keeping allowed descendants',
    rules: [
      permissionRule(ALLOW, 'ROOT/b/**'),
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(ALLOW, 'ROOT/work/secret/**'),
    ],
  },
  {
    expected: ['/'],
    name: 'drop nested roots covered by the filesystem root',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(ALLOW, '*'),
    ],
  },
];
