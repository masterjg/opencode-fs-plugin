import {
  ALLOW,
  ASK,
  DENY,
  permissionRule,
  type RootCase,
} from './permission-rules-cases.js';

/** Root translation cases covering later-rule invalidation. */
export const ROOT_CASES_B: readonly RootCase[] = [
  {
    expected: ['ROOT/work'],
    name: 'ignore earlier deny and ask rules before an allow',
    rules: [
      permissionRule(DENY, 'ROOT/work/**'),
      permissionRule(ASK, '/var/**'),
      permissionRule(ALLOW, 'ROOT/work/**'),
    ],
  },
  {
    expected: ['ROOT/work'],
    name: 'keep an allow beside a disjoint later deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, '/var/run/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later descendant deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, 'ROOT/work/secret/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later ancestor ask',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/sub/**'),
      permissionRule(ASK, 'ROOT/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with an equal later deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, 'ROOT/work/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a leading star against a later deny',
    rules: [
      permissionRule(ALLOW, '*'),
      permissionRule(DENY, 'ROOT/a/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later wildcard deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/a/**'),
      permissionRule(DENY, '*'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later question-glob deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, 'ROOT/work/se?ret/**'),
    ],
  },
  {
    expected: ['ROOT/work'],
    name: 'keep an allow disjoint from a later wildcard deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, '/home/*/secret/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later leading-question deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, '?ome/**'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a shorter later prefix',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, 'ROOT/w*'),
    ],
  },
  {
    expected: [],
    name: 'drop the filesystem-root allow with a later wildcard deny',
    rules: [
      permissionRule(ALLOW, '*'),
      permissionRule(DENY, 'ROOT/*/x'),
    ],
  },
  {
    expected: [],
    name: 'drop an allow with a later literal deny',
    rules: [
      permissionRule(ALLOW, 'ROOT/work/**'),
      permissionRule(DENY, 'ROOT/work/file'),
    ],
  },
];
