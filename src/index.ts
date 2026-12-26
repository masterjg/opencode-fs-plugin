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
import { ignoreCleanupError } from './core/job-helpers.js';
import { NO_VALUE } from './core/absent.js';
import type { PermissionAssertInput } from './core/permissions.js';
import { permissionRulesReader } from './core/permission-rules.js';
import { Plugin } from '@opencode/plugin';
import { registerJobTool } from './job-tool.js';
import type { Ro } from './core/readonly.js';
import { Sandbox } from './core/sandbox.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import { TOOLS } from './tool-registry.js';

const createRegistrationContext = async (ctx: Ro<SetupContext>, sandbox: Ro<Sandbox>): Promise<RegistrationContext> => {
  const concurrency: number = clampConcurrency(
    typeof ctx.options.concurrency === 'number' ? ctx.options.concurrency : NO_VALUE,
  );
  return {
    assertPermission: async (request: Ro<PermissionAssertInput>): Promise<void> => {
      await ctx.permission.assert(request);
    },
    commandEnvFiles: resolveCommandEnvFiles(ctx.options.commandEnvFiles, sandbox.root),
    commandEnvVars: resolveCommandEnvVars(ctx.options.commandEnvVars),
    commandPaths: await resolveCommandPaths(
      ctx.options.commandPaths,
      sandbox.root,
      concurrency,
    ),
    concurrency,
    jobs: jobManager(ctx),
    permissionRules: permissionRulesReader(ctx),
    sandbox,
  };
};
const registerTools = async (
  ctx: Ro<SetupContext>,
  deps: Ro<RegistrationContext>,
): Promise<Awaited<ReturnType<SetupContext['tool']['transform']>>> => await ctx.tool.transform(
  (editor: Ro<ToolEditor>): void => {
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
export default Plugin.define({
  id: 'opencode-fs-plugin',
  async setup(ctx: SetupContext): Promise<() => void> {
    const sandbox: Sandbox = await Sandbox.create(sandboxRoot(ctx));
    const deps: RegistrationContext = await createRegistrationContext(ctx, sandbox);
    const registration: Awaited<ReturnType<typeof ctx.tool.transform>> = await registerTools(ctx, deps);
    return (): void => {
      deps.jobs.dispose().catch(ignoreCleanupError);
      registration.dispose().catch(ignoreCleanupError);
    };
  },
});
