import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import {
  commandJsonEnvCase,
  commandSecretEnvCase,
} from './command-env-file-builders.js';
import {
  namedKey39,
  namedKey48,
  namedKey49,
  namedKey50,
  namedKey51,
} from '../named-keys.js';

const Q1: string = `
[["command environment","passes configured entries to the child and accepts an empty value",{"$hook":0}],\
["command environment","does not automatically add configured values to result metadata",{"$hook":1}],\
["command environment","overlays per-call entries on configured values and keeps unrelated ones",\
{"$hook":2}]]
`;

const MARKED_SCRIPT = [
  'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER,',
  ' empty: process.env.FS_TEST_EMPTY }))',
].join('');

const OVERLAY_SCRIPT = [
  'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER,',
  ' keep: process.env.FS_TEST_KEEP, only: process.env.FS_TEST_ONLY,',
  ' empty: process.env.FS_TEST_EMPTY }))',
].join('');

const Q1H: readonly CaseRun[] = [
  commandJsonEnvCase(
    { args: ['-e', MARKED_SCRIPT], command: 'node' },
    { commandEnvVars: { [namedKey48]: '', [namedKey50]: 'configured-value' } },
    { empty: '', marker: 'configured-value' },
  ),
  commandSecretEnvCase(
    { args: ['-e', "process.stdout.write('ok')"], command: 'node' },
    { options: { commandEnvVars: { [namedKey39]: 'fs-config-secret-9c1f' } }, secret: 'fs-config-secret-9c1f' },
  ),
  commandJsonEnvCase(
    {
      args: ['-e', OVERLAY_SCRIPT],
      command: 'node',
      envVars: { ...{ [namedKey48]: '', [namedKey50]: 'call-value' }, ...{ [namedKey51]: 'call-only' } },
    },
    {
      commandEnvVars: {
        ...{ [namedKey48]: 'configured', [namedKey49]: 'keep-value' },
        ...{ [namedKey50]: 'configured-value' },
      },
    },
    {
      ...{ empty: '', keep: 'keep-value' },
      ...{ marker: 'call-value', only: 'call-only' },
    },
  ),
];

runCommandRows(Q1, Q1H);
