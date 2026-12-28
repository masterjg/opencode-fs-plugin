import type { FsPluginDependencies } from './fs-plugin-dependencies.js';
import type { PluginCleanup } from './plugin-cleanup.js';
import type { PluginEntrypoint } from './plugin-entrypoint.js';
import type { RegistrationContext } from '../core/contracts/registration-context.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { Sandbox } from '../core/sandbox/sandbox.js';
import type { SetupContext } from './setup-context.js';
import type { ToolTransformHandle } from './tool-transform-handle.js';

const PLUGIN_ID = 'opencode-fs-plugin';

/** Filesystem plugin entrypoint wiring sandbox, registration, and tool setup. */
export class FsPlugin implements PluginEntrypoint {
  public readonly id: string = PLUGIN_ID;

  private readonly dependencies: Ro<FsPluginDependencies>;

  public constructor(dependencies: Ro<FsPluginDependencies>) {
    this.dependencies = dependencies;
  }

  public async setup(context: Ro<SetupContext>): Promise<PluginCleanup> {
    const root: string = this.dependencies.rootResolver.resolve(context);
    const sandbox: Sandbox = await this.dependencies.sandboxFactory.create(root);
    const registration: RegistrationContext = await this.dependencies
      .registrationContextFactory.create(context, sandbox);
    const handle: ToolTransformHandle = await this.dependencies.toolRegistrar.register(
      context,
      registration,
    );
    return {
      dispose: async (): Promise<void> => {
        try {
          await registration.jobs.dispose();
        } finally {
          await handle.dispose();
        }
      },
    };
  }
}
