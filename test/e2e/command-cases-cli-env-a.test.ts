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
  W1siY29tbWFuZCBlbnZpcm9ubWVudCIsInBhc3NlcyBjb25maWd1cmVkIGVudHJpZXMgaW50byBhIHBpcGUgY29tbWFuZCBzdGFn
  ZSIseyIkaG9vayI6MH1dLFsiY29tbWFuZCBlbnZpcm9ubWVudCIsIm92ZXJsYXlzIHBlci1jYWxsIGVudHJpZXMgaW4gYSBwaXBl
  IGNvbW1hbmQgc3RhZ2UiLHsiJGhvb2siOjF9XSxbImNvbW1hbmQgZW52aXJvbm1lbnQiLCJkb2VzIG5vdCBmb3J3YXJkIHVucmVs
  YXRlZCBwYXJlbnQgZW52aXJvbm1lbnQgdmFyaWFibGVzIix7IiRob29rIjoyfV0sWyJjb21tYW5kIGVudmlyb25tZW50Iiwib3Zl
  cnJpZGVzIHByZXNldCB2YWx1ZXMgd2hpbGUgcHJvY2FnZSBvd25zIGFjdGl2ZSBwcm94eSB2YXJpYWJsZXMiLHsiJGhvb2siOjN9
  XSxbImNvbW1hbmQgZW52aXJvbm1lbnQiLCJrZWVwcyBUTVBESVIgdG9vbC1tYW5hZ2VkIHVuZGVyIHRoZSBjb25maWd1cmVkIHRl
  bXAgcm9vdCIseyIkaG9vayI6NH1dLFsiY29tbWFuZCBlbnZpcm9ubWVudCIsInJlamVjdHMgaW52YWxpZCBwZXItY2FsbCBlbnRy
  aWVzIHdpdGhvdXQgcnVubmluZyBvciBsZWFraW5nIHZhbHVlcyIseyIkaG9vayI6NX1dLFsiY29tbWFuZCBlbnZpcm9ubWVudCIs
  ImRvZXMgbm90IGFkZCBwZXItY2FsbCB2YWx1ZXMgdG8gcmVzdWx0IG1ldGFkYXRhIix7IiRob29rIjo2fV1d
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
