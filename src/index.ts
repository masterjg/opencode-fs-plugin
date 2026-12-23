import {
  jobManager,
  registerSpecTool,
  type RegistrationContext,
  sandboxRoot,
  type SetupContext,
} from './registration.js';
import {
  resolveCommandEnvFiles,
  resolveCommandEnvVars,
  resolveCommandPaths,
} from './tools/command.js';
import { clampConcurrency } from './core/parallel.js';
import type { DeepReadonly } from './core/readonly.js';
import { ignoreCleanupError } from './core/job-helpers.js';
import { NO_VALUE } from './core/absent.js';
import type { PermissionAssertInput } from './core/permissions.js';
import { Plugin } from '@opencode/plugin';
import { registerJobTool } from './job-tool.js';
import { Sandbox } from './core/sandbox.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import { TOOLS } from './tool-registry.js';

/** Register the filesystem plugin and its tools. */
export default Plugin.define({
  id: 'opencode-fs-plugin',
  async setup(ctx: SetupContext): Promise<() => void> {
    const sandbox: Sandbox = await Sandbox.create(sandboxRoot(ctx));
    const concurrency: number = clampConcurrency(
      typeof ctx.options.concurrency === 'number' ? ctx.options.concurrency : NO_VALUE,
    );
    const deps: RegistrationContext = {
      assertPermission: async (request: DeepReadonly<PermissionAssertInput>): Promise<void> =>
        await ctx.permission.assert(request),
      commandEnvFiles: resolveCommandEnvFiles(ctx.options.commandEnvFiles, sandbox.root),
      commandEnvVars: resolveCommandEnvVars(ctx.options.commandEnvVars),
      commandPaths: await resolveCommandPaths(
        ctx.options.commandPaths,
        sandbox.root,
        concurrency,
      ),
      concurrency,
      jobs: jobManager(ctx),
      sandbox,
    };
    const registration: Awaited<ReturnType<typeof ctx.tool.transform>> = await ctx.tool.transform(
      (editor: DeepReadonly<ToolEditor>): void => {
        editor.namespace({
          description: 'Linux-style filesystem and text tools with native command semantics.',
          name: 'fs',
        });
        for (const spec of TOOLS) {
          registerSpecTool(
            editor,
            spec,
            deps,
          );
        }
        registerJobTool(editor, deps.jobs);
      },
    );
    return (): void => {
      deps.jobs.dispose().catch(ignoreCleanupError);
      registration.dispose().catch(ignoreCleanupError);
    };
  },
});
