import {
  type CaseRow,
  commandCase,
  parsed,
  register,
  runCommand,
} from './command-support-cli-runner.js';
import {
  jsonOf,
  stringOf,
} from '../values.js';
import {
  namedKey39,
  namedKey48,
  namedKey49,
  namedKey50,
  namedKey51,
} from '../named-keys.js';
import { expect } from 'vitest';
import { expectMetadataClean } from './command-support-cli-fixture.js';

const MARKED_SCRIPT = [
  'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER,',
  ' empty: process.env.FS_TEST_EMPTY }))',
].join('');

const OVERLAY_SCRIPT = [
  'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER,',
  ' keep: process.env.FS_TEST_KEEP, only: process.env.FS_TEST_ONLY,',
  ' empty: process.env.FS_TEST_EMPTY }))',
].join('');

const ROWS: readonly CaseRow[] = [
  commandCase(
    'command environment',
    'passes configured entries to the child and accepts an empty value',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(
        sb,
        { args: ['-e', MARKED_SCRIPT], command: 'node' },
        { commandEnvVars: { [namedKey48]: '', [namedKey50]: 'configured-value' } },
      );
      expect(jsonOf(stringOf(parsed(result).stdout))).toEqual({ empty: '', marker: 'configured-value' });
    },
  ),
  commandCase(
    'command environment',
    'does not automatically add configured values to result metadata',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(
        sb,
        { args: ['-e', "process.stdout.write('ok')"], command: 'node' },
        { commandEnvVars: { [namedKey39]: 'fs-config-secret-9c1f' } },
      );
      expect(jsonOf(result.result.stdout.toString())).toMatchObject({ stdout: 'ok' });
      expectMetadataClean(result, 'fs-config-secret-9c1f');
    },
  ),
  commandCase(
    'command environment',
    'overlays per-call entries on configured values and keeps unrelated ones',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(
        sb,
        {
          args: ['-e', OVERLAY_SCRIPT],
          command: 'node',
          envVars: {
            [namedKey48]: '',
            [namedKey50]: 'call-value',
            [namedKey51]: 'call-only',
          },
        },
        {
          commandEnvVars: {
            [namedKey48]: 'configured',
            [namedKey49]: 'keep-value',
            [namedKey50]: 'configured-value',
          },
        },
      );
      expect(jsonOf(stringOf(parsed(result).stdout))).toEqual({
        empty: '',
        keep: 'keep-value',
        marker: 'call-value',
        only: 'call-only',
      });
    },
  ),
];

register(ROWS);
