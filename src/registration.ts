import { getRuntime, withRuntime } from './core/runtime.js';
import {
  guarded,
  jsonResult,
  sessionOwner,
} from './job-tool.js';
import { JobManager, type JobStatus } from './core/jobs.js';
import { mutableSchema, parseSchema } from './core/schema.js';
import {
  type PermissionAssert,
  type PermissionAssertInput,
  PermissionGate,
} from './core/permissions.js';
import { type RenderedResult, renderResult } from './core/format.js';
import type { AnyTool } from './tool-registry.js';
import type { DeepReadonly } from './core/readonly.js';
import type { EnvFileSource } from './core/env-file.js';
import type { Sandbox } from './core/sandbox.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import type { ToolResult } from './core/types.js';
import type { TSchema } from '@sinclair/typebox';
import { typebox } from './core/typebox.js';
import { ZERO } from './core/numbers.js';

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
interface ToolExecutionContext {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
  readonly signal: DeepReadonly<AbortSignal>;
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

/** @param schema - @returns */
const withBackground = function withBackground(schema: DeepReadonly<TSchema>): TSchema {
  const background: TSchema = typebox.optional(
    typebox.boolean({
      description:
        'Run this operation as a background job and return a job id immediately. Use fs.job to wait, inspect, cancel, or list jobs.',
    }),
  );
  return typebox.composite([mutableSchema(schema), typebox.object({ background })], { additionalProperties: false });
};

/** Everything a tool registration needs from the plugin setup. */
export interface RegistrationContext {
  readonly assertPermission: PermissionAssert;
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Record<string, string>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly jobs: JobManager;
  readonly sandbox: Sandbox;
}

/** Resolves the sandbox root from the plugin context. @param ctx - @returns */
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

/** Creates the job manager configured by the plugin options. @param ctx - @returns */
export const jobManager = (ctx: OptionsContext): JobManager =>
  new JobManager(typeof ctx.options.jobDir === 'string' ? { dir: ctx.options.jobDir } : {});

/** Runs one tool call as a background job and renders its handle. @returns the job handle */
const runBackgroundSpec = async ({
  jobs,
  tool,
  run,
  context,
}: DeepReadonly<{
  context: { readonly sessionID: string };
  jobs: JobManager;
  run: (signal: DeepReadonly<AbortSignal>) => Promise<RenderedResult>;
  tool: string;
}>): Promise<RenderedResult> => {
  const owner: string = sessionOwner(context);
  const job: JobStatus = await jobs.start(
    tool,
    run,
    owner,
  );
  return jsonResult(
    {
      jobId: job.id,
      state: job.state,
      statusPath: job.statusPath,
      tool: job.tool,
    },
    {
      background: true,
      jobId: job.id,
      ok: true,
      statusPath: job.statusPath,
    },
  );
};

/** Registers one fs tool and its background-capable execute hook. @param editor - @param spec - @param deps - */
const isBackgroundRequest = (value: unknown): value is { readonly background?: unknown } =>
  typeof value === 'object' && value !== null && 'background' in value;
export const registerSpecTool = (
  editor: DeepReadonly<ToolEditor>,
  spec: DeepReadonly<AnyTool>,
  deps: DeepReadonly<RegistrationContext>,
): void => {
  const schema: TSchema = withBackground(spec.schema);
  editor.add({
    description: spec.description,
    execute: async (input: unknown, context: ToolExecutionContext): Promise<RenderedResult> =>
      await guarded(async (): Promise<RenderedResult> => {
        const parsed: never = parseSchema<never>(
          schema,
          input,
          `${spec.name} input`,
        );
        const request: unknown = parsed;
        const identity: {
          agent: string;
          id: string;
          messageID: string;
          sessionID: string;
        } = {
          agent: context.agent,
          id: context.id,
          messageID: context.messageID,
          sessionID: context.sessionID,
        };

        /** @param action - @returns */
        const permissionFor: (action: string) => PermissionGate = (action: string): PermissionGate =>
          new PermissionGate(
            identity,
            action,
            (full: string): string => deps.sandbox.resource(full),
            deps.assertPermission,
          );

        /** @param signal - @returns */
        const runSpec: (signal: DeepReadonly<AbortSignal>) => Promise<RenderedResult> = async (
          signal: DeepReadonly<AbortSignal>,
        ): Promise<RenderedResult> => {
          const result: ToolResult = await withRuntime(
            getRuntime(),
            async (): Promise<ToolResult> =>
              await spec.run(
                {
                  commandEnvFiles: deps.commandEnvFiles,
                  commandEnvVars: deps.commandEnvVars,
                  commandPaths: deps.commandPaths,
                  concurrency: deps.concurrency,
                  permission: permissionFor(`fs_${spec.name}`),
                  permissionFor,
                  sandbox: deps.sandbox,
                  signal,
                  tmpdir: getRuntime().tmpdir(),
                },
                parsed,
                {},
              ),
          );
          return renderResult(result);
        };
        const background: boolean = isBackgroundRequest(request) && request.background === true;
        return background
          ? await runBackgroundSpec({
            context,
            jobs: deps.jobs,
            run: runSpec,
            tool: spec.name,
          })
          : await runSpec(context.signal);
      }),
    input: schema,
    name: spec.name,
    options: { namespace: 'fs', permission: `fs_${spec.name}` },
  });
};
