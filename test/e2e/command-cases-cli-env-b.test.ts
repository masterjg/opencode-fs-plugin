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
[["command env files","merges configured values, files in order, and the per-call overlay",{"$hook":0}],\
["command env files","lets a later file override an earlier file and the configured value",{"$hook":1}],\
["command env files","re-reads configured files on every command",{"$hook":2}],["command env files",\
"fails before spawning when a configured file is missing, a directory, or a device",{"$hook":3}],\
["command env files","fails before spawning on malformed file content without leaking values",\
{"$hook":4}]]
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
