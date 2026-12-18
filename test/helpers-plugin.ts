import { commandPathsFor } from "./helpers-node.js";
import type { DeepReadonly } from "../src/core/readonly.js";
import { NO_VALUE } from "../src/core/absent.js";
import type { PermissionAssertInput } from "../src/core/permissions.js";
import { stringArrayOf } from "./values.js";
import type { TSchema } from "@sinclair/typebox";

interface FakeTool {
  description: string;
  execute: (input: unknown, context: DeepReadonly<FakeToolContext>) => Promise<unknown>;
  input: DeepReadonly<TSchema>;
  name: string;
  options?: { namespace?: string; permission?: string };
}

export interface FakeEditor {
  add: (tool: DeepReadonly<FakeTool>) => void;
  namespace: (namespace: DeepReadonly<{ description: string; name: string }>) => void;
  namespaceValue?: { description: string; name: string };
  tools: FakeTool[];
}

export interface FakeToolContext {
  agent: string;
  id: string;
  messageID: string;
  sessionID: string;
  signal: AbortSignal;
}

export interface FakePluginContext {
  location: { directory: string; project: { canonical: string } };
  options: Record<string, unknown>;
  permission: { assert: (request: PermissionAssertInput) => Promise<void> };
  tool: {
    transform: (
      callback: (editor: DeepReadonly<FakeEditor>) => void,
    ) => Promise<{ dispose: () => Promise<void> }>;
  };
}

interface PluginHarness {
  context: FakePluginContext;
  editor: FakeEditor;
  permissionRequests: PermissionAssertInput[];
}

/**
 * Normalizes configured command paths from plugin options.
 *
 * @param options - Plugin options.
 * @returns The configured paths, or undefined when absent or not an array.
 */
const configuredCommandPaths = function configuredCommandPaths(options: DeepReadonly<Record<string, unknown>>): readonly string[] | undefined {
  const value: unknown = options.commandPaths;
  if (value === NO_VALUE || !Array.isArray(value)) {return NO_VALUE;}
  return stringArrayOf(value, "commandPaths");
};

/**
 * Adds the resolved Node prefix when command paths were not configured.
 *
 * @param root - Sandbox root.
 * @param options - Plugin options.
 * @returns Resolved plugin options.
 */
const resolvedPluginOptions = function resolvedPluginOptions(root: string, options: DeepReadonly<Record<string, unknown>>): Record<string, unknown> {
  if (options.commandPaths !== NO_VALUE && !Array.isArray(options.commandPaths)) {return { ...options };}
  return {
    ...options,
    commandPaths: commandPathsFor(root, configuredCommandPaths(options), true),
  };
};

/**
 * Creates the fake editor used to capture registered tools.
 *
 * @returns The fake editor.
 */
const makeEditor = function makeEditor(): FakeEditor {
  const editor: FakeEditor = {
    add: (tool: DeepReadonly<FakeTool>) : void => {
      editor.tools.push(tool);
    },
    namespace: (namespace: DeepReadonly<{ description: string; name: string }>) : void => {
      editor.namespaceValue = namespace;
    },
    tools: [],
  };
  return editor;
};

/**
 * Creates the fake plugin context used by registration tests.
 *
 * @param root - Sandbox root.
 * @param options - Resolved plugin options.
 * @param editor - Fake editor.
 * @param permissionRequests - Permission request sink.
 * @returns The fake plugin context.
 */
const makeContext = function makeContext(
  root: string,
  options: DeepReadonly<Record<string, unknown>>,
  editor: DeepReadonly<FakeEditor>,
  onRequest: (request: PermissionAssertInput) => void,
): FakePluginContext {
  return {
    location: { directory: root, project: { canonical: root } },
    options: { ...options },
    permission: {
      assert: async (request: PermissionAssertInput) : Promise<void> => { await Promise.resolve();
        onRequest(request);
      },
    },
    tool: {
      transform: async (callback: (target: DeepReadonly<FakeEditor>) => void) : Promise<{ dispose: () => Promise<void> }> => { await Promise.resolve();
        callback(editor);
        return { dispose: async () : Promise<void> => { await Promise.resolve(); } };
      },
    },
  };
};

/**
 * Builds the fake plugin plumbing registration tests drive.
 *
 * @param root - Sandbox root reported through the plugin location.
 * @param options - Plugin options exposed to the registration callback.
 * @returns Context, editor and recorded permission requests.
 */
export const makePluginHarness = (root: string, options: DeepReadonly<Record<string, unknown>> = {}): PluginHarness => {
  const permissionRequests: PermissionAssertInput[] = [];
  const editor: FakeEditor = makeEditor();
  const onRequest = function onRequest(request: PermissionAssertInput): void {
    permissionRequests.push(request);
  };
  const context: FakePluginContext = makeContext(root, resolvedPluginOptions(root, options), editor, onRequest);
  return {
    context,
    editor,
    permissionRequests,
  };
};

/**
 * Builds a fake tool execution context.
 *
 * @returns The fake tool execution context.
 */
export const makeToolContext = function makeToolContext(): FakeToolContext {
  return {
    agent: "worker",
    id: "call_test",
    messageID: "msg_test",
    sessionID: "ses_test",
    signal: new AbortController().signal,
  };
};
