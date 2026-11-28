/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import type { TSchema } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { EnvFileSource } from "../src/core/env-file.js";
import { PermissionGate, type PermissionAssertInput } from "../src/core/permissions.js";
import { parseSchema } from "../src/core/schema.js";
import { type Sandbox } from "../src/core/sandbox.js";
import type { ToolResult, ToolSpec } from "../src/core/types.js";

export interface RunSpecOptions {
  deny?: boolean;
  /** Reject only fs_command_network, leaving the tool's own permissions allowed. */
  denyNetwork?: boolean;
  /** Reject only the removed fs_exec_network action; it must not affect a run. */
  denyLegacyNetwork?: boolean;
  concurrency?: number;
  signal?: AbortSignal;
  tmpdir?: string;
  stdin?: AsyncIterable<Buffer>;
  /** Executables allowed by the mocked fs_command permission, when set. */
  allowCommands?: readonly string[];
  /** Canonical trusted executable directories, as resolved by the plugin option. */
  commandPaths?: readonly string[];
  /** Extra child environment entries, as resolved by the plugin option. */
  commandEnvVars?: Readonly<Record<string, string>>;
  /** Resolved env-file sources, as produced by the plugin option resolver. */
  commandEnvFiles?: readonly EnvFileSource[];
}

export interface RunSpecResult<I> {
  input: I;
  result: ToolResult;
  requests: PermissionAssertInput[];
}

export async function makeRoot(prefix: string = "fs-plugin-test-"): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function makeOutside(): Promise<{ dir: string; file: string }> {
  const dir: string = await makeRoot("fs-plugin-outside-");
  const file: string = path.join(dir, "secret.txt");
  await fs.writeFile(file, "secret\n");
  return { dir, file };
}

export async function runSpec<I>(
  spec: ToolSpec<I>,
  rawInput: unknown,
  sandbox: Sandbox,
  options: RunSpecOptions = {},
): Promise<RunSpecResult<I>> {
  const input: I = parseSchema<I>(
                     spec.schema,
                     rawInput,
                     `${spec.name} input`,
                   );
  const requests: PermissionAssertInput[] = [];
  const gate: PermissionGate = new PermissionGate(
    {
      sessionID: "ses_test",
      agent: "worker",
      messageID: "msg_test",
      id: "call_test",
    },
    `fs_${spec.name}`,
    (full: string) : string => sandbox.resource(full),
    async (request: PermissionAssertInput) : Promise<void> => {
      requests.push(request);
      if (denied(
            options,
            request.action,
            request.resources)
          ) throw new Error("permission denied by test");
    },
  );
  const result: ToolResult = await spec.run(
    {
      sandbox,
      permission: gate,
      permissionFor: (action: string) : PermissionGate =>
        new PermissionGate(
          {
            sessionID: "ses_test",
            agent: "worker",
            messageID: "msg_test",
            id: "call_test",
          },
          action,
          (full: string) : string => sandbox.resource(full),
          async (request: PermissionAssertInput) : Promise<void> => {
            requests.push(request);
            if (denied(
                  options,
                  request.action,
                  request.resources)
                ) {
              throw new Error("permission denied by test");
            }
          },
        ),
      concurrency: options.concurrency ?? 4,
      signal: options.signal ?? new AbortController().signal,
      tmpdir: options.tmpdir ?? os.tmpdir(),
      commandPaths: options.commandPaths ?? [],
      commandEnvVars: options.commandEnvVars ?? {},
      commandEnvFiles: options.commandEnvFiles ?? [],
    },
    input,
    options.stdin === undefined ? {} : { stdin: options.stdin },
  );
  return {
    input,
    result,
    requests,
  };
}

function denied(options: RunSpecOptions, action: string, resources: readonly string[]): boolean {
  if (options.deny === true) return true;
  if (options.denyNetwork === true && action === "fs_command_network") return true;
  if (options.denyLegacyNetwork === true && action === "fs_exec_network") return true;
  if (action === "fs_command" && options.allowCommands !== undefined) {
    return resources.some((resource: string) : boolean => !options.allowCommands?.includes(resource));
  }
  return false;
}

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

export interface FakeEditor {
  namespaceValue?: { name: string; description: string };
  namespace: (namespace: { name: string; description: string }) => void;
  add: (tool: FakeEditor["tools"][number]) => void;
  tools: Array<{
    name: string;
    description: string;
    input: TSchema;
    options?: { namespace?: string; permission?: string };
    execute: (input: unknown, context: FakeToolContext) => Promise<unknown>;
  }>;
}

export interface FakeToolContext {
  sessionID: string;
  agent: string;
  messageID: string;
  id: string;
  signal: AbortSignal;
}

export interface FakePluginContext {
  options: Record<string, unknown>;
  location: { project: { canonical: string }; directory: string };
  tool: {
    transform: (
      callback: (editor: FakeEditor) => void,
    ) => Promise<{ dispose: () => Promise<void> }>;
  };
  permission: { assert: (request: PermissionAssertInput) => Promise<void> };
}

export function makePluginHarness(root: string, options: Record<string, unknown> = {}): {
  context: FakePluginContext;
  editor: FakeEditor;
  permissionRequests: PermissionAssertInput[];
} {
  const permissionRequests: PermissionAssertInput[] = [];
  const editor: FakeEditor = {
    tools: [],
    namespace: (namespace: { name: string; description: string; }) : void => {
      editor.namespaceValue = namespace;
    },
    add: (tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : void => {
      editor.tools.push(tool);
    },
  };
  const context: FakePluginContext = {
    options,
    location: { project: { canonical: root }, directory: root },
    tool: {
      transform: async (callback: (editor: FakeEditor) => void) : Promise<{ dispose: () => Promise<void>; }> => {
        callback(editor);
        return { dispose: async () : Promise<void> => {} };
      },
    },
    permission: {
      assert: async (request: PermissionAssertInput) : Promise<void> => {
        permissionRequests.push(request);
      },
    },
  };
  return {
    context,
    editor,
    permissionRequests,
  };
}

export async function* bufferStream(data: string | Buffer): AsyncGenerator<Buffer> {
  yield typeof data === "string" ? Buffer.from(data, "utf8") : data;
}

export function makeToolContext(): FakeToolContext {
  return {
    sessionID: "ses_test",
    agent: "worker",
    messageID: "msg_test",
    id: "call_test",
    signal: new AbortController().signal,
  };
}
