import { executeSpecTool, type ToolExecutionContext } from './core/registration-spec.js';
import type { AnyTool } from './tool-registry.js';
import { JobManager } from './core/jobs.js';
import type { PermissionAssertInput } from './core/permissions.js';
import type { RegistrationContext } from './core/registration-context.js';
import type { RenderedResult } from './core/format.js';
import type { Ro } from './core/readonly.js';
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
    readonly concurrency?: Exclude<Extract<Exclude<Extract<unknown, unknown>, never>, unknown>, never>;
    readonly jobDir?: unknown;
  };
}
export interface SetupContext extends RootContext, OptionsContext {
  readonly permission: {
    readonly assert: (request: Ro<PermissionAssertInput>) => Promise<void>;
  };
  readonly tool: {
    readonly transform: (
      callback: (editor: Ro<ToolEditor>) => void,
    ) => Promise<{ readonly dispose: () => Promise<void> }>;
  };
}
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
export const jobManager = (ctx: OptionsContext): JobManager => new JobManager(
  typeof ctx.options.jobDir === 'string' ? { dir: ctx.options.jobDir } : {},
);
export const registerSpecTool = (editor: Ro<ToolEditor>, spec: Ro<AnyTool>, deps: Ro<RegistrationContext>): void => {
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
