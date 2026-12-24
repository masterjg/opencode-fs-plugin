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
  W1siY29tbWFuZCBlbnYgZmlsZXMiLCJyZWplY3RzIGFuIG92ZXJzaXplZCBmaWxlIGJlZm9yZSBzcGF3bmluZyIseyIkaG9vayI6
  MH1dLFsiY29tbWFuZCBlbnYgZmlsZXMiLCJmb2xsb3dzIGEgY29uZmlndXJlZCBzeW1saW5rIHRvIGEgcmVndWxhciBlbnYgZmls
  ZSIseyIkaG9vayI6MX1dLFsiY29tbWFuZCBlbnYgZmlsZXMiLCJwYXNzZXMgZmlsZSBlbnRyaWVzIGludG8gYSBwaXBlIGNvbW1h
  bmQgc3RhZ2UiLHsiJGhvb2siOjJ9XSxbImNvbW1hbmQgZW52IGZpbGVzIiwiZG9lcyBub3QgYWRkIGZpbGUtZGVyaXZlZCB2YWx1
  ZXMgdG8gcmVzdWx0IG1ldGFkYXRhIix7IiRob29rIjozfV0sWyJjb21tYW5kIGVudiBmaWxlcyIsInZhbGlkYXRlcyBhbmQgcmVz
  b2x2ZXMgdGhlIGNvbW1hbmRFbnZGaWxlcyBvcHRpb24iLHsiJGhvb2siOjR9XV0=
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
