import {
  executeSpecTool,
  type ToolExecutionContext,
} from './core/registration-spec.js';
import type { AnyTool } from './tool-registry.js';
import type { DeepReadonly } from './core/readonly.js';
import { JobManager } from './core/jobs.js';
import type { PermissionAssertInput } from './core/permissions.js';
import type { RegistrationContext } from './core/registration-context.js';
import type { RenderedResult } from './core/format.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import type { TSchema } from '@sinclair/typebox';
import { withBackground } from './core/registration-schema.js';
import { ZERO } from './core/numbers.js';
export type { RegistrationContext };

export interface RootContext {
  readonly location: {
    readonly directory: string;
    readonly project: { readonly canonical: string };
  };
}
export interface OptionsContext {
  readonly options: {
    readonly commandEnvFiles?: unknown;
    readonly commandEnvVars?: unknown;
    readonly commandPaths?: unknown;
    readonly concurrency?: unknown;
    readonly jobDir?: unknown;
  };
}
export interface SetupContext extends RootContext, OptionsContext {
  readonly permission: {
    readonly assert: (request: DeepReadonly<PermissionAssertInput>) => Promise<void>;
  };
  readonly tool: {
    readonly transform: (
      callback: (editor: DeepReadonly<ToolEditor>) => void,
    ) => Promise<{ readonly dispose: () => Promise<void> }>;
  };
}

/**
 * Resolves the sandbox root from the plugin context.
 * @param ctx - Plugin root context.
 * @returns The raw sandbox root path.
 */
export const sandboxRoot = (ctx: RootContext): string => {
  let rawRoot: string = ctx.location.project.canonical;
  if (rawRoot.length === ZERO) {
    rawRoot = ctx.location.directory;
  }
  if (rawRoot.length === ZERO) {
    throw new Error('opencode-fs-plugin: could not determine a sandbox root.');
  }
  return rawRoot;
};

/**
 * Creates the job manager configured by the plugin options.
 * @param ctx - Plugin option context.
 * @returns The job manager.
 */
export const jobManager = (ctx: OptionsContext): JobManager => new JobManager(
  typeof ctx.options.jobDir === 'string' ? { dir: ctx.options.jobDir } : {},
);

/**
 * Registers one fs tool and its background-capable execute hook.
 * @param editor - Tool editor.
 * @param spec - Tool specification.
 * @param deps - Registration dependencies.
 */
export const registerSpecTool = (
  editor: DeepReadonly<ToolEditor>,
  spec: DeepReadonly<AnyTool>,
  deps: DeepReadonly<RegistrationContext>,
): void => {
  const schema: TSchema = withBackground(spec.schema);
  editor.add({
    description: spec.description,
    execute: async (input: unknown, context: ToolExecutionContext): Promise<RenderedResult> => await executeSpecTool(
      spec,
      deps,
      schema,
      input,
      context,
    ),
    input: schema,
    name: spec.name,
    options: { namespace: 'fs', permission: `fs_${spec.name}` },
  });
};
