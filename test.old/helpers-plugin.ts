import { commandPathsFor } from './helpers-node.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { NO_VALUE } from '../src/core/absent.js';
import type { PermissionAssertInput } from '../src/core/permissions.js';
import { stringArrayOf } from './values.js';
import type { TSchema } from '@sinclair/typebox';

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
  agent?: unknown;
  location: { directory: string; project: { canonical: string } };
  options: Record<string, unknown>;
  permission: { assert: (request: PermissionAssertInput) => Promise<void> };
  session?: unknown;
  tool: {
    transform: (callback: (editor: DeepReadonly<FakeEditor>) => void) => Promise<{ dispose: () => Promise<void> }>;
  };
}

interface PluginHarness {
  context: FakePluginContext;
  editor: FakeEditor;
  permissionRequests: PermissionAssertInput[];
}

/** Normalizes configured command paths from plugin options. */
const configuredCommandPaths = (options: DeepReadonly<Record<string, unknown>>): readonly string[] | undefined => {
  const value: unknown = options.commandPaths;
  if (value === NO_VALUE || !Array.isArray(value)) {
    return NO_VALUE;
  }
  return stringArrayOf(value, 'commandPaths');
};

/** Resolves the plugin options, appending the running Node prefix unless the caller supplied explicit command roo... */
const resolvedPluginOptions = function resolvedPluginOptions(
  root: string,
  options: DeepReadonly<Record<string, unknown>>,
): Record<string, unknown> {
  if (options.commandPaths !== NO_VALUE && !Array.isArray(options.commandPaths)) {
    return { ...options };
  }
  return {
    ...options,
    commandPaths: commandPathsFor(
      root,
      configuredCommandPaths(options),
      true,
    ),
  };
};

/** Creates the fake editor used to capture registered tools. */
const makeEditor = (): FakeEditor => {
  const editor: FakeEditor = {
    add: (tool: DeepReadonly<FakeTool>): void => {
      editor.tools.push(tool);
    },
    namespace: (namespace: DeepReadonly<{ description: string; name: string }>): void => {
      editor.namespaceValue = namespace;
    },
    tools: [],
  };
  return editor;
};

/** Builds the fake plugin context. */
const makeContext = (
  root: string,
  options: DeepReadonly<Record<string, unknown>>,
  editor: DeepReadonly<FakeEditor>,
  onRequest: (request: PermissionAssertInput) => void,
): FakePluginContext => ({
  location: { directory: root, project: { canonical: root } },
  options: { ...options },
  permission: {
    assert: async (request: PermissionAssertInput): Promise<void> => {
      await Promise.resolve();
      onRequest(request);
    },
  },
  tool: {
    transform: async (
      callback: (target: DeepReadonly<FakeEditor>) => void,
    ): Promise<{ dispose: () => Promise<void> }> => {
      await Promise.resolve();
      callback(editor);
      return {
        dispose: async (): Promise<void> => {
          await Promise.resolve();
        },
      };
    },
  },
});

/** Builds the fake plugin plumbing registration tests drive. */
export const makePluginHarness = (root: string, options: DeepReadonly<Record<string, unknown>> = {}): PluginHarness => {
  const permissionRequests: PermissionAssertInput[] = [];
  const editor: FakeEditor = makeEditor();
  const onRequest = (request: PermissionAssertInput): void => {
    permissionRequests.push(request);
  };
  const context: FakePluginContext = makeContext(
    root,
    resolvedPluginOptions(root, options),
    editor,
    onRequest,
  );
  return {
    context,
    editor,
    permissionRequests,
  };
};

/** Builds a fake tool execution context. */
export const makeToolContext = (): FakeToolContext => ({
  ...{ agent: 'worker', id: 'call_test' },
  ...{ messageID: 'msg_test', sessionID: 'ses_test' },
  ...{ signal: new AbortController().signal },
});
