import type { Disposable } from '@/core/contracts/disposable.js';
import type { PluginEntrypoint } from '@/plugin/plugin-entrypoint.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { RegistrationContextFactory } from '@/plugin/registration-context-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Factory as SandboxFactory } from '@/core/sandbox/lifecycle/factory.js';
import type { SandboxRootResolver } from '@/plugin/sandbox-root-resolver.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { BatchRegistrar as ToolBatchRegistrar } from '@/plugin/tool/batch-registrar.js';

const PLUGIN_ID = 'opencode-fs-plugin';

/**
 * Filesystem plugin entrypoint wiring sandbox, registration, and tool setup.
 */
export class FsPlugin implements PluginEntrypoint {
  public readonly id: string = PLUGIN_ID;

  private readonly services: {
    readonly registrationContextFactory: Ro<RegistrationContextFactory>;
    readonly rootResolver: Ro<SandboxRootResolver>;
    readonly sandboxFactory: Ro<SandboxFactory>;
    readonly toolRegistrar: Ro<ToolBatchRegistrar>;
  };

  /**
   * Creates the fs plugin instance.
   *
   * @param rootResolver The root resolver input.
   * @param sandboxFactory The sandbox factory input.
   * @param registrationContextFactory The registration context factory input.
   * @param toolRegistrar The tool registrar input.
   */
  public constructor(
    rootResolver: Ro<SandboxRootResolver>,
    sandboxFactory: Ro<SandboxFactory>,
    registrationContextFactory: Ro<RegistrationContextFactory>,
    toolRegistrar: Ro<ToolBatchRegistrar>,
  ) {
    this.services = {
      registrationContextFactory,
      rootResolver,
      sandboxFactory,
      toolRegistrar,
    };
  }

  /**
   * Handles the setup operation.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  public async setup(context: Ro<SetupContext>): Promise<Disposable> {
    const root: string = this.services.rootResolver.resolve(context);
    const sandbox: Sandbox = await this.services.sandboxFactory.create(root);
    const registration: RegistrationContext = await this
      .services.registrationContextFactory.create(context, sandbox);
    const handle: Disposable = await this.services.toolRegistrar.register(
      context,
      registration,
    );
    return {
      /**
       * Handles the dispose operation.
       */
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
