import { type CaseRun, runCommandRows } from './command-support-cli-runner.js';
import {
  envResolutionCase,
  pipeFileEnvCase,
  secretFileEnvCase,
  symlinkEnvCase,
} from './command-env-file-builders.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { MAX_ENV_FILE_BYTES } from '../../src/core/env-file.js';
import { rejectEnvCase } from './command-env-failure-builders.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command env files',
    'rejects an oversized file before spawning',
    withProperty('$hook', ZERO),
  ],
  [
    'command env files',
    'follows a configured symlink to a regular env file',
    withProperty('$hook', ONE),
  ],
  [
    'command env files',
    'passes file entries into a pipe command stage',
    withProperty('$hook', TWO),
  ],
  [
    'command env files',
    'does not add file-derived values to result metadata',
    withProperty('$hook', THREE),
  ],
  [
    'command env files',
    'validates and resolves the commandEnvFiles option',
    withProperty('$hook', FOUR),
  ],
];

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
