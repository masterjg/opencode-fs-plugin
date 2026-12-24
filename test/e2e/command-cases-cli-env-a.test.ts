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
  namedKey38,
  namedKey45,
  namedKey46,
  namedKey50,
  namedKey52,
} from '../named-keys.js';

const Q1: string = `
[["command environment","passes configured entries into a pipe command stage",{"$hook":0}],["command \
environment","overlays per-call entries in a pipe command stage",{"$hook":1}],["command environment",\
"does not forward unrelated parent environment variables",{"$hook":2}],["command environment","overrides \
preset values while procage owns active proxy variables",{"$hook":3}],["command environment","keeps \
TMPDIR tool-managed under the configured temp root",{"$hook":4}],["command environment","rejects invalid \
per-call entries without running or leaking values",{"$hook":5}],["command environment","does not add \
per-call values to result metadata",{"$hook":6}]]
`;

const Q1H: readonly CaseRun[] = [
  pipeEnvCase({
    expected: 'piped-env',
    script: "process.stdout.write(process.env.FS_PIPE_MARKER ?? 'missing')",
    vars: { [namedKey45]: 'piped-env' },
  }),
  pipeStagesCase({
    expected: 'call:only',
    script: 'process.stdout.write(process.env.FS_PIPE_MARKER + ":" + process.env.FS_PIPE_ONLY)',
    stageEnv: { [namedKey45]: 'call', [namedKey46]: 'only' },
    vars: { [namedKey45]: 'global' },
  }),
  envOverrideCase(
    { [namedKey52]: 'parent-secret' },
    'process.stdout.write(process.env.FS_TEST_PARENT_ONLY ?? "missing")',
    { commandEnvVars: { [namedKey50]: 'configured' } },
    'missing',
  ),
  proxyEnvCase('process.stdout.write(JSON.stringify({ proxy: process.env.HTTP_PROXY, home: process.env.HOME }))'),
  tmpdirEnvCase('fs-command-env-tmp-'),
  invalidEnvCase('s3cret-call\0value'),
  commandStdoutSecretCase(
    {
      ...{ args: ['-e', "process.stdout.write(process.env.FS_CALL_SECRET ?? 'missing')"], command: 'node' },
      ...{ envVars: { [namedKey38]: 'fs-call-secret-4a7d' } },
    },
    'fs-call-secret-4a7d',
  ),
];

runCommandRows(Q1, Q1H);
