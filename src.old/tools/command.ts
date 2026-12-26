import * as path from 'node:path';
import {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  type ExecOutcome,
  executeCommand,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  type PolicyDocument,
  proxyGapReason,
  resolveExecutable,
} from './command-exec.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  envEntryString,
  optionEntries,
  resolveCommandPaths,
} from './command-paths.js';
import {
  HUNDRED,
  NUMBER_600000,
  ONE,
} from '../core/numbers.js';
import {
  schemaArray,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaRecord,
  schemaString,
  schemaUnknown,
} from '../core/schema-builder.js';
import type { EnvFileSource } from '../core/env-file.js';
import { mutatingFilterTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  proxyGapReason,
  resolveExecutable,
};
export type { ExecOutcome, PolicyDocument };
export * from './command-exports-0.js';
export { resolveCommandPaths };
export const resolveCommandEnvFiles = (raw: unknown, projectRoot: string): EnvFileSource[] => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandEnvFiles must be an array of .env file paths.');
  const seen: Set<string> = new Set<string>();
  const files: EnvFileSource[] = [];
  for (const [index, entry] of entries.entries()) {
    const full: string = path.resolve(projectRoot, envEntryString(entry, 'commandEnvFiles'));
    if (seen.has(full)) {
      continue;
    }
    seen.add(full);
    files.push({ index, path: full });
  }
  return files;
};
type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    args: schemaOptional(
      schemaArray(schemaString(), { description: 'Arguments passed verbatim to the executable.' }),
    ),
    command: schemaString(
      { description: 'Allowlisted executable name, without a path or shell syntax.', minLength: ONE },
    ),
    cwd: schemaOptional(
      schemaString(
        { description: 'Working directory inside the project. Default: project root.', minLength: ONE },
      ),
    ),
    envVars: schemaOptional(
      schemaRecord(
        '^[\\\\s\\\\S]*$',
        schemaUnknown(),
        {
          description: 'Object mapping environment variable names to string values. Shallow per-call '
            + 'overlay on the plugin `commandEnvVars` and `commandEnvFiles` values: '
            + 'same name overrides, unspecified values remain. Same rules as the '
            + 'plugin option; `PATH` and `TMPDIR` are refused.',
        },
      ),
    ),
    stdin: schemaOptional(
      schemaString({ description: 'Text for stdin when the tool is not used in a pipe.' }),
    ),
    timeoutMs: schemaOptional(
      schemaInteger(
        {
          description: 'Timeout in milliseconds. Default: 120000.',
          maximum: NUMBER_600000,
          minimum: HUNDRED,
        },
      ),
    ),
  },
  { additionalProperties: false },
);
export const commandTool: ToolSpec<InputSchemaInput> = mutatingFilterTool<InputSchemaInput>(
  'command',
  'Run an executable allowed by fs_command in a procage sandbox without a shell. Direct calls return '
  + 'JSON; pipe stages pass raw stdout. An optional per-call `envVars` overwrites selected plugin '
  + '`commandEnvVars` or `commandEnvFiles` values for this invocation only. Trusted executable '
  + 'directories configured by the plugin `commandPaths` option are searched before PATH; they are not '
  + 'per-call arguments. Network egress uses procage\'s per-run proxy (transparent for proxy-unaware '
  + 'TCP on Linux tier T1) and asks fs_command_network for each flow\'s host; IPv4 TCP is supported, '
  + 'while non-DNS UDP/QUIC and IPv6 AAAA-only transparent paths are unsupported.',
  [
    inputSchema,
    async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise {
      return await executeCommand(
        ctx,
        input,
        io,
      );
    },
  ],
);
