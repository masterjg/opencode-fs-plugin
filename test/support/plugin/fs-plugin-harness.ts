import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import { FsPlugin } from '@/plugin/fs-plugin.js';
import type { FsPluginDependencies } from '@/plugin/fs-plugin-dependencies.js';
import type { PluginCleanup } from '@/plugin/plugin-cleanup.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { RegistrationContextFactory } from '@/plugin/registration-context-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RootContext } from '@/plugin/root-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { SandboxFactory } from '@/core/sandbox/sandbox-factory.js';
import type { SandboxRootResolver } from '@/plugin/sandbox-root-resolver.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { ToolBatchRegistrar } from '@/plugin/tool-batch-registrar.js';
import type { ToolTransformHandle } from '@/plugin/tool-transform-handle.js';

interface FactoryCall {
  readonly context: Ro<SetupContext>;
  readonly sandbox: Ro<Sandbox>;
}

interface RegisterCall {
  readonly context: Ro<SetupContext>;
  readonly registration: Ro<RegistrationContext>;
}

/** Plugin setup harness recording sandbox, registration, and disposal calls. */
export class FsPluginHarness {
  public readonly context: SetupContext = pluginSupport.setupContext();

  public readonly factoryCalls: FactoryCall[] = [];

  public readonly handleDisposeCalls: number[] = [];

  public readonly jobs: DisposableJobManager;

  public readonly plugin: FsPlugin;

  public readonly registerCalls: RegisterCall[] = [];

  public readonly registration: RegistrationContext;

  public readonly rootCalls: Ro<RootContext>[] = [];

  public readonly sandbox: Ro<Sandbox>;

  public readonly sandboxCreateCalls: string[] = [];

  private readonly root: string;

  public constructor(
    runtime: Ro<Runtime>,
    root: string,
    sandbox: Ro<Sandbox>,
    failure?: Ro<Error>,
  ) {
    this.root = root;
    this.sandbox = sandbox;
    this.jobs = new DisposableJobManager(failure);
    this.registration = pluginSupport.registration({
      gates: new RecordingGateFactory(),
      jobs: this.jobs,
      runtime,
      sandbox,
    });
    this.plugin = new FsPlugin(this.dependencies());
  }

  public async setup(): Promise<PluginCleanup> {
    return await this.plugin.setup(this.context);
  }

  private contextFactory(): RegistrationContextFactory {
    return {
      create: async (
        context: Ro<SetupContext>,
        sandbox: Ro<Sandbox>,
      ): Promise<RegistrationContext> => {
        await Promise.resolve();
        this.factoryCalls.push({ context, sandbox });
        return this.registration;
      },
    };
  }

  private dependencies(): FsPluginDependencies {
    return {
      registrationContextFactory: this.contextFactory(),
      rootResolver: this.rootResolver(),
      sandboxFactory: this.sandboxFactory(),
      toolRegistrar: this.toolRegistrar(),
    };
  }

  private handle(): ToolTransformHandle {
    return {
      dispose: async (): Promise<void> => {
        await Promise.resolve();
        this.handleDisposeCalls.push(this.jobs.disposeCalls);
      },
    };
  }

  private rootResolver(): SandboxRootResolver {
    return {
      resolve: (context: Ro<RootContext>): string => {
        this.rootCalls.push(context);
        return this.root;
      },
    };
  }

  private sandboxFactory(): SandboxFactory {
    return {
      create: async (rawRoot: string): Promise<Sandbox> => {
        this.sandboxCreateCalls.push(rawRoot);
        return await Promise.resolve(this.sandbox);
      },
    };
  }

  private toolRegistrar(): ToolBatchRegistrar {
    return {
      register: async (
        context: Ro<SetupContext>,
        registration: Ro<RegistrationContext>,
      ): Promise<ToolTransformHandle> => {
        await Promise.resolve();
        this.registerCalls.push({ context, registration });
        return this.handle();
      },
    };
  }
}
