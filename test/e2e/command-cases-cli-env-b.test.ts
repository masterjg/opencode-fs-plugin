import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import {
  malformedEnvCase,
  rejectedFilesEnvCase,
} from './command-env-failure-builders.js';
import {
  namedKey40,
  namedKey41,
  namedKey42,
} from '../named-keys.js';
import {
  overlayEnvCase,
  rotateEnvCase,
  twoFileOrderCase,
} from './command-env-builders.js';
const Q1: string = `
  W1siY29tbWFuZCBlbnYgZmlsZXMiLCJtZXJnZXMgY29uZmlndXJlZCB2YWx1ZXMsIGZpbGVzIGluIG9yZGVyLCBhbmQgdGhlIHBl
  ci1jYWxsIG92ZXJsYXkiLHsiJGhvb2siOjB9XSxbImNvbW1hbmQgZW52IGZpbGVzIiwibGV0cyBhIGxhdGVyIGZpbGUgb3ZlcnJp
  ZGUgYW4gZWFybGllciBmaWxlIGFuZCB0aGUgY29uZmlndXJlZCB2YWx1ZSIseyIkaG9vayI6MX1dLFsiY29tbWFuZCBlbnYgZmls
  ZXMiLCJyZS1yZWFkcyBjb25maWd1cmVkIGZpbGVzIG9uIGV2ZXJ5IGNvbW1hbmQiLHsiJGhvb2siOjJ9XSxbImNvbW1hbmQgZW52
  IGZpbGVzIiwiZmFpbHMgYmVmb3JlIHNwYXduaW5nIHdoZW4gYSBjb25maWd1cmVkIGZpbGUgaXMgbWlzc2luZywgYSBkaXJlY3Rv
  cnksIG9yIGEgZGV2aWNlIix7IiRob29rIjozfV0sWyJjb21tYW5kIGVudiBmaWxlcyIsImZhaWxzIGJlZm9yZSBzcGF3bmluZyBv
  biBtYWxmb3JtZWQgZmlsZSBjb250ZW50IHdpdGhvdXQgbGVha2luZyB2YWx1ZXMiLHsiJGhvb2siOjR9XV0=
`;

const ROTATE_FIRST: string = 'FS_ENV_ROTATE=first\n';
const ROTATE_SECOND: string = 'FS_ENV_ROTATE=second\n';
const ROTATE_SCRIPT: string = "process.stdout.write(process.env.FS_ENV_ROTATE ?? 'missing')";

const Q1H: readonly CaseRun[] = [
  overlayEnvCase({
    commandEnvVars: { [namedKey40]: 'yes', [namedKey41]: 'configured' },
    envVars: { [namedKey41]: 'call-value' },
    expected: {
      ...{ configured: 'yes', empty: '' },
      ...{ keep: 'keep', marker: 'call-value' },
      ...{ one: 'one', two: 'two' },
    },
    first: 'FS_ENV_MARKER=file-one\nFS_ENV_ONE=one\nFS_ENV_KEEP=keep\nFS_ENV_EMPTY=from-file\n',
    script: [
      'process.stdout.write(JSON.stringify({ marker: process.env.FS_ENV_MARKER,',
      ' one: process.env.FS_ENV_ONE, two: process.env.FS_ENV_TWO,',
      ' keep: process.env.FS_ENV_KEEP, empty: process.env.FS_ENV_EMPTY,',
      ' configured: process.env.FS_ENV_CONFIGURED }))',
    ].join(''),
    second: 'FS_ENV_MARKER=file-two\nFS_ENV_TWO=two\nFS_ENV_EMPTY=\n',
  }),
  twoFileOrderCase(
    'FS_ENV_ORDER=first\n',
    'FS_ENV_ORDER=second\n',
    "process.stdout.write(process.env.FS_ENV_ORDER ?? 'missing')",
    { [namedKey42]: 'configured' },
    'second',
  ),
  rotateEnvCase({
    expectedFirst: 'first',
    expectedSecond: 'second',
    first: ROTATE_FIRST,
    script: ROTATE_SCRIPT,
    second: ROTATE_SECOND,
  }),
  rejectedFilesEnvCase,
  malformedEnvCase('fs-env-secret-7d2a'),
];

runCommandRows(Q1, Q1H);
