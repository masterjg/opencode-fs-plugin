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
  W1siY29tbWFuZCBlbnZpcm9ubWVudCIsInBhc3NlcyBjb25maWd1cmVkIGVudHJpZXMgdG8gdGhlIGNoaWxkIGFuZCBhY2NlcHRz
  IGFuIGVtcHR5IHZhbHVlIix7IiRob29rIjowfV0sWyJjb21tYW5kIGVudmlyb25tZW50IiwiZG9lcyBub3QgYXV0b21hdGljYWxs
  eSBhZGQgY29uZmlndXJlZCB2YWx1ZXMgdG8gcmVzdWx0IG1ldGFkYXRhIix7IiRob29rIjoxfV0sWyJjb21tYW5kIGVudmlyb25t
  ZW50Iiwib3ZlcmxheXMgcGVyLWNhbGwgZW50cmllcyBvbiBjb25maWd1cmVkIHZhbHVlcyBhbmQga2VlcHMgdW5yZWxhdGVkIG9u
  ZXMiLHsiJGhvb2siOjJ9XV0=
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
