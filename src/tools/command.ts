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
import { decodeSchema } from '../core/json-schema.js';
import type { EnvFileSource } from '../core/env-file.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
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
type InputSchemaSpec = `
args:s[]?
command:s
cwd:s?
envVars:r(u)?
stdin:s?
timeoutMs:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["command"],\
"properties":{"args":{"description":"Arguments passed verbatim to the executable.","type":"array",\
"items":{"type":"string"}},"command":{"description":"Allowlisted executable name, without a path or shell \
syntax.","minLength":1,"type":"string"},"cwd":{"description":"Working directory inside the project. \
Default: project root.","minLength":1,"type":"string"},"envVars":{"description":"Object mapping \
environment variable names to string values. Shallow per-call overlay on the plugin \`commandEnvVars\` \
and \`commandEnvFiles\` values: same name overrides, unspecified values remain. Same rules as the plugin \
option; \`PATH\` and \`TMPDIR\` are refused.","type":"object","patternProperties":{"^[\\\\s\\\\S]*$":{}}},\
"stdin":{"description":"Text for stdin when the tool is not used in a pipe.","type":"string"},\
"timeoutMs":{"description":"Timeout in milliseconds. Default: 120000.","maximum":600000,"minimum":100,\
"type":"integer"}}}
`);
const COMMAND_META: string = `
{"description":"Run an executable allowed by fs_command in a procage sandbox without a shell. Direct \
calls return JSON; pipe stages pass raw stdout. An optional per-call \`envVars\` overwrites selected \
plugin \`commandEnvVars\` or \`commandEnvFiles\` values for this invocation only. Trusted executable \
directories configured by the plugin \`commandPaths\` option are searched before PATH; they are not \
per-call arguments. Network egress uses procage's per-run proxy (transparent for proxy-unaware TCP on \
Linux tier T1) and asks fs_command_network for each flow's host; IPv4 TCP is supported, while non-DNS \
UDP/QUIC and IPv6 AAAA-only transparent paths are unsupported.","mutates":true,"name":"command",\
"pipeable":"filter"}
`;
export const commandTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(COMMAND_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise {
    return await executeCommand(
      ctx,
      input,
      io,
    );
  },
]);
