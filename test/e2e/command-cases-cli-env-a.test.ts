import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import {
  commandStdoutSecretCase,
  envOverrideCase,
  invalidEnvCase,
  pipeEnvCase,
  pipeStagesCase,
  proxyEnvCase,
  tmpdirEnvCase,
} from './command-env-a-builders.js';
import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command environment',
    'passes configured entries into a pipe command stage',
    withProperty('$hook', ZERO),
  ],
  [
    'command environment',
    'overlays per-call entries in a pipe command stage',
    withProperty('$hook', ONE),
  ],
  [
    'command environment',
    'does not forward unrelated parent environment variables',
    withProperty('$hook', TWO),
  ],
  [
    'command environment',
    'overrides preset values while procage owns active proxy variables',
    withProperty('$hook', THREE),
  ],
  [
    'command environment',
    'keeps TMPDIR tool-managed under the configured temp root',
    withProperty('$hook', FOUR),
  ],
  [
    'command environment',
    'rejects invalid per-call entries without running or leaking values',
    withProperty('$hook', FIVE),
  ],
  [
    'command environment',
    'does not add per-call values to result metadata',
    withProperty('$hook', SIX),
  ],
];

const Q1H: readonly CaseRun[] = [
  pipeEnvCase({
    expected: 'piped-env',
    script: "process.stdout.write(process.env.FS_PIPE_MARKER ?? 'missing')",
    vars: { ...withProperty('FS_PIPE_MARKER', 'piped-env') },
  }),
  pipeStagesCase({
    expected: 'call:only',
    script: 'process.stdout.write(process.env.FS_PIPE_MARKER + ":" + process.env.FS_PIPE_ONLY)',
    stageEnv: { ...withProperty('FS_PIPE_MARKER', 'call'), ...withProperty('FS_PIPE_ONLY', 'only') },
    vars: { ...withProperty('FS_PIPE_MARKER', 'global') },
  }),
  envOverrideCase(
    { ...withProperty('FS_TEST_PARENT_ONLY', 'parent-secret') },
    'process.stdout.write(process.env.FS_TEST_PARENT_ONLY ?? "missing")',
    { commandEnvVars: { ...withProperty('FS_TEST_MARKER', 'configured') } },
    'missing',
  ),
  proxyEnvCase('process.stdout.write(JSON.stringify({ proxy: process.env.HTTP_PROXY, home: process.env.HOME }))'),
  tmpdirEnvCase('fs-command-env-tmp-'),
  invalidEnvCase('s3cret-call\0value'),
  commandStdoutSecretCase(
    {
      ...{ args: ['-e', "process.stdout.write(process.env.FS_CALL_SECRET ?? 'missing')"], command: 'node' },
      ...{ envVars: { ...withProperty('FS_CALL_SECRET', 'fs-call-secret-4a7d') } },
    },
    'fs-call-secret-4a7d',
  ),
];

runCommandRows(Q1, Q1H);
