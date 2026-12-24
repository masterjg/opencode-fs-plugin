import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import { commandJsonEnvCase, commandSecretEnvCase } from './command-env-file-builders.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command environment',
    'passes configured entries to the child and accepts an empty value',
    withProperty('$hook', ZERO),
  ],
  [
    'command environment',
    'does not automatically add configured values to result metadata',
    withProperty('$hook', ONE),
  ],
  [
    'command environment',
    'overlays per-call entries on configured values and keeps unrelated ones',
    withProperty('$hook', TWO),
  ],
];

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
    { commandEnvVars: { ...withProperty('FS_TEST_EMPTY', ''), ...withProperty('FS_TEST_MARKER', 'configured-value') } },
    { empty: '', marker: 'configured-value' },
  ),
  commandSecretEnvCase(
    { args: ['-e', "process.stdout.write('ok')"], command: 'node' },
    {
      options: { commandEnvVars: { ...withProperty('FS_CONFIG_SECRET', 'fs-config-secret-9c1f') } },
      secret: 'fs-config-secret-9c1f',
    },
  ),
  commandJsonEnvCase(
    {
      args: ['-e', OVERLAY_SCRIPT],
      command: 'node',
      envVars: {
        ...{ ...withProperty('FS_TEST_EMPTY', ''), ...withProperty('FS_TEST_MARKER', 'call-value') },
        ...{ ...withProperty('FS_TEST_ONLY', 'call-only') },
      },
    },
    {
      commandEnvVars: {
        ...{ ...withProperty('FS_TEST_EMPTY', 'configured'), ...withProperty('FS_TEST_KEEP', 'keep-value') },
        ...{ ...withProperty('FS_TEST_MARKER', 'configured-value') },
      },
    },
    {
      ...{ empty: '', keep: 'keep-value' },
      ...{ marker: 'call-value', only: 'call-only' },
    },
  ),
];

runCommandRows(Q1, Q1H);
