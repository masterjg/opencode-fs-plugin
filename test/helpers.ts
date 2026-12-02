import type { TSchema } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { EnvFileSource } from "../src/core/env-file.js";
import { PermissionGate, type PermissionAssertInput } from "../src/core/permissions.js";
import { parseSchema } from "../src/core/schema.js";
import { type Sandbox } from "../src/core/sandbox.js";
import type { ToolResult, ToolSpec } from "../src/core/types.js";

/**
 * Returns whether `child` is `parent` or lives below it.
 *
 * @param {string} child
 * @param {string} parent
 * @returns {boolean}
 */
function isInside(child: string, parent: string): boolean {
  const relative: string = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

/**
 * Reports whether a path resolves to the running Node binary.
 *
 * @param {string} candidate
 * @param {string} binary
 * @returns {Promise<boolean>}
 */
async function isNodeBinary(candidate: string, binary: string): Promise<boolean> {
  try {
    return await fs.realpath(candidate) === binary;
  } catch {
    return false;
  }
}

/**
 * Finds the install prefix that owns the running Node binary.
 *
 * The command sandbox grants exec on the executable's directory and its parent
 * only. That covers distributions whose `bin/` and `lib/` are siblings, but not
 * split installs such as Homebrew, where the runtime libraries live in sibling
 * formula directories. Walking to the highest non-root ancestor whose
 * `bin/node` resolves to the running binary reproduces the prefix the runtime
 * `commandPaths` option grants, so tests use the same Node as the plugin.
 *
 * @returns {Promise<readonly string[]>} Absolute prefixes, empty when unknown.
 */
async function nodeCommandPaths(): Promise<readonly string[]> {
  const binary: string = await fs.realpath(process.execPath);
  const boundary: string = path.parse(binary).root;
  let directory: string = path.dirname(binary);
  let prefix: string | undefined;
  while (directory !== boundary) {
    const candidate: string = path.join(
      directory,
      "bin",
      "node",
    );
    const match: boolean = await isNodeBinary(candidate, binary);
    if (match) prefix = directory;
    directory = path.dirname(directory);
  }
  return prefix === undefined ? [] : [prefix];
}

const NODE_COMMAND_PATHS: readonly string[] = await nodeCommandPaths();

/**
 * Resolves the trusted command roots for a test context.
 *
 * @param {string} root
 * @param {undefined | readonly string[]} configured
 * @param {boolean} grantNode
 * @returns {readonly string[]}
 */
function commandPathsFor(root: string, configured: readonly string[] | undefined, grantNode: boolean): readonly string[] {
  const declared: readonly string[] = configured ?? [];
  if (!grantNode) return declared;
  return [
    ...declared,
    ...NODE_COMMAND_PATHS.filter((prefix: string) : boolean => !isInside(prefix, root)),
  ];
}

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
  /**
   * Add the running Node install prefix to the trusted command roots.
   *
   * Enabled by default so the same Node the plugin uses can load its runtime
   * libraries. Disable it only for tests that inspect the spawn environment
   * without executing the child.
   */
  grantNode?: boolean;
  /** Extra child environment entries, as resolved by the plugin option. */
  commandEnvVars?: Readonly<Record<string, string>>;
  /** Resolved env-file sources, as produced by the plugin option resolver. */
  commandEnvFiles?: readonly EnvFileSource[];
}

export interface RunSpecResult<I> {
  input: I;
  result: ToolResult;
  requests: PermissionAssertInput[];
  /** Trusted command roots resolved for this run. */
  commandPaths: readonly string[];
}

/**
 * Creates an empty temporary directory under the OS temp root.
 *
 * @param {string} [prefix]
 * @returns {Promise<string>}
 */
export async function makeRoot(prefix: string = "fs-plugin-test-"): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

/**
 * Creates a temporary directory containing a secret file outside the sandbox.
 *
 * @returns {Promise<{ dir: string; file: string }>}
 */
export async function makeOutside(): Promise<{ dir: string; file: string }> {
  const dir: string = await makeRoot("fs-plugin-outside-");
  const file: string = path.join(dir, "secret.txt");
  await fs.writeFile(file, "secret\n");
  return { dir, file };
}

interface RunDefaults {
  concurrency: number;
  signal: AbortSignal;
  tmpdir: string;
  commandEnvVars: Readonly<Record<string, string>>;
  commandEnvFiles: readonly EnvFileSource[];
  stdin: { stdin: AsyncIterable<Buffer> } | undefined;
}

/**
 * Resolves the optional context fields with their test defaults.
 *
 * @param {RunSpecOptions} options
 * @returns {RunDefaults}
 */
function runDefaults(options: RunSpecOptions): RunDefaults {
  return {
    concurrency: options.concurrency ?? 4,
    signal: options.signal ?? new AbortController().signal,
    tmpdir: options.tmpdir ?? os.tmpdir(),
    commandEnvVars: options.commandEnvVars ?? {},
    commandEnvFiles: options.commandEnvFiles ?? [],
    stdin: options.stdin === undefined ? undefined : { stdin: options.stdin },
  };
}

/**
 * Runs a tool spec against a sandbox with a recorded permission gate.
 *
 * @param {ToolSpec<I>} spec
 * @param {unknown} rawInput
 * @param {Sandbox} sandbox
 * @param {RunSpecOptions} [options]
 * @returns {Promise<RunSpecResult<I>>}
 */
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
        request.resources,
      )
          ) throw new Error("permission denied by test");
    },
  );
  const commandPaths: readonly string[] = commandPathsFor(
    sandbox.root,
    options.commandPaths,
    options.grantNode !== false,
  );
  const defaults: RunDefaults = runDefaults(options);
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
              request.resources,
            )
                ) {
              throw new Error("permission denied by test");
            }
          },
        ),
      concurrency: defaults.concurrency,
      signal: defaults.signal,
      tmpdir: defaults.tmpdir,
      commandPaths,
      commandEnvVars: defaults.commandEnvVars,
      commandEnvFiles: defaults.commandEnvFiles,
    },
    input,
    defaults.stdin ?? {},
  );
  return {
    input,
    result,
    requests,
    commandPaths,
  };
}

type DenialRule = (options: RunSpecOptions, action: string) => boolean;

const DENIAL_RULES: readonly DenialRule[] = [
  (options: RunSpecOptions) : boolean => options.deny === true,
  (options: RunSpecOptions, action: string) : boolean => options.denyNetwork === true && action === "fs_command_network",
  (options: RunSpecOptions, action: string) : boolean => options.denyLegacyNetwork === true && action === "fs_exec_network",
];

/**
 * Applies the configured denial rules to a permission request.
 *
 * @param {RunSpecOptions} options
 * @param {string} action
 * @param {readonly string[]} resources
 * @returns {boolean}
 */
function denied(options: RunSpecOptions, action: string, resources: readonly string[]): boolean {
  if (DENIAL_RULES.some((rule: DenialRule) : boolean => rule(options, action))) return true;
  if (action !== "fs_command" || options.allowCommands === undefined) return false;
  const allowed: readonly string[] = options.allowCommands;
  return resources.some((resource: string) : boolean => !allowed.includes(resource));
}

/**
 * Reports whether a path exists without following symlinks.
 *
 * @param {string} target
 * @returns {Promise<boolean>}
 */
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
  tools: {
    name: string;
    description: string;
    input: TSchema;
    options?: { namespace?: string; permission?: string };
    execute: (input: unknown, context: FakeToolContext) => Promise<unknown>;
  }[];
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

/**
 * Builds a fake plugin context, editor, and permission log for a sandbox root.
 *
 * @param {string} root
 * @param {Record<string, unknown>} [options]
 * @returns {{ context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; }}
 */
export function makePluginHarness(root: string, options: Record<string, unknown> = {}): {
  context: FakePluginContext;
  editor: FakeEditor;
  permissionRequests: PermissionAssertInput[];
} {
  const permissionRequests: PermissionAssertInput[] = [];
  const configured: readonly string[] | undefined = Array.isArray(options.commandPaths)
    ? options.commandPaths as readonly string[]
    : undefined;
  const resolvedOptions: Record<string, unknown> = options.commandPaths !== undefined && !Array.isArray(options.commandPaths)
    ? options
    : {
      ...options,
      commandPaths: commandPathsFor(
        root,
        configured,
        true,
      ),
    };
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
    options: resolvedOptions,
    location: { project: { canonical: root }, directory: root },
    tool: {
      transform: async (callback: (editor: FakeEditor) => void) : Promise<{ dispose: () => Promise<void>; }> => {
        callback(editor);
        return { dispose: async () : Promise<void> => {
          return;
        } };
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

/**
 * Yields one buffer for the provided string or buffer.
 *
 * @param {string | Buffer} data
 * @returns {AsyncGenerator<Buffer>}
 */
export async function* bufferStream(data: string | Buffer): AsyncGenerator<Buffer> {
  yield typeof data === "string" ? Buffer.from(data, "utf8") : data;
}

/**
 * Builds a fake tool execution context.
 *
 * @returns {FakeToolContext}
 */
export function makeToolContext(): FakeToolContext {
  return {
    sessionID: "ses_test",
    agent: "worker",
    messageID: "msg_test",
    id: "call_test",
    signal: new AbortController().signal,
  };
}
