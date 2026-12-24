import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import {
  envResolutionCase,
  pipeFileEnvCase,
  secretFileEnvCase,
  symlinkEnvCase,
} from './command-env-file-builders.js';
import { MAX_ENV_FILE_BYTES } from '../../src/core/env-file.js';
import { rejectEnvCase } from './command-env-failure-builders.js';

const Q1: string = `
[["command env files","rejects an oversized file before spawning",{"$hook":0}],["command env files",\
"follows a configured symlink to a regular env file",{"$hook":1}],["command env files","passes file \
entries into a pipe command stage",{"$hook":2}],["command env files","does not add file-derived values to \
result metadata",{"$hook":3}],["command env files","validates and resolves the commandEnvFiles option",\
{"$hook":4}]]
`;

const Q1H: readonly CaseRun[] = [
  rejectEnvCase({
    chmod: false,
    code: 'invalid',
    content: `A=${'x'.repeat(MAX_ENV_FILE_BYTES)}`,
    fileName: 'huge.env',
    marker: 'spawned-huge',
  }),
  symlinkEnvCase(
    'FS_ENV_LINK=followed\n',
    "process.stdout.write(process.env.FS_ENV_LINK ?? 'missing')",
    'followed',
  ),
  pipeFileEnvCase(
    'FS_PIPE_ENV=from-file\n',
    "process.stdout.write(process.env.FS_PIPE_ENV ?? 'missing')",
    'from-file',
  ),
  secretFileEnvCase({
    content: 'FS_ENV_SECRET=fs-env-metadata-3b8c\n',
    script: "process.stdout.write(process.env.FS_ENV_SECRET ?? 'missing')",
    secret: 'fs-env-metadata-3b8c',
  }),
  envResolutionCase,
];

runCommandRows(Q1, Q1H);
