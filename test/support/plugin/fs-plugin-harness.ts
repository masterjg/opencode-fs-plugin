import type { Disposable } from '@/core/contracts/disposable.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import { FsPlugin } from '@/plugin/fs-plugin.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { RegistrationContextFactory } from '@/plugin/registration-context-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootContext } from '@/plugin/root-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Factory as SandboxFactory } from '@/core/sandbox/lifecycle/factory.js';
import type { SandboxRootResolver } from '@/plugin/sandbox-root-resolver.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { BatchRegistrar as ToolBatchRegistrar } from '@/plugin/tool/batch-registrar.js';

interface FactoryCall {
  readonly context: Ro<SetupContext>;
  readonly sandbox: Ro<Sandbox>;
}

interface RegisterCall {
  readonly context: Ro<SetupContext>;
  readonly registration: Ro<RegistrationContext>;
}

/**
 * Plugin setup harness recording sandbox, registration, and disposal calls.
 */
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

  /**
   * Creates the fs plugin harness instance.
   *
   * @param runtime The runtime input.
   * @param root The root input.
   * @param sandbox The sandbox input.
   * @param failure The failure input.
   */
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
    this.plugin = new FsPlugin(
      this.rootResolver(),
      this.sandboxFactory(),
      this.contextFactory(),
      this.toolRegistrar(),
    );
  }

  /**
   * Handles the setup operation.
   *
   * @returns The resulting value.
   */
  public async setup(): Promise<Disposable> {
    return await this.plugin.setup(this.context);
  }

  /**
   * Handles the context factory operation.
   *
   * @returns The resulting value.
   */
  private contextFactory(): RegistrationContextFactory {
    return {
      /**
       * Creates the configured value.
       *
       * @param context The context input.
       * @param sandbox The sandbox input.
       * @returns The resulting value.
       */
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

  /**
   * Handles the configured value.
   *
   * @returns The resulting value.
   */
  private handle(): Disposable {
    return {
      /**
       * Handles the dispose operation.
       */
      dispose: async (): Promise<void> => {
        await Promise.resolve();
        this.handleDisposeCalls.push(this.jobs.disposeCalls);
      },
    };
  }

  /**
   * Handles the root resolver operation.
   *
   * @returns The resulting value.
   */
  private rootResolver(): SandboxRootResolver {
    return {
      /**
       * Resolves the configured value.
       *
       * @param context The context input.
       * @returns The resulting value.
       */
      resolve: (context: Ro<RootContext>): string => {
        this.rootCalls.push(context);
        return this.root;
      },
    };
  }

  /**
   * Handles the sandbox factory operation.
   *
   * @returns The resulting value.
   */
  private sandboxFactory(): SandboxFactory {
    return {
      /**
       * Creates the configured value.
       *
       * @param rawRoot The raw root input.
       * @returns The resulting value.
       */
      create: async (rawRoot: string): Promise<Sandbox> => {
        this.sandboxCreateCalls.push(rawRoot);
        return await Promise.resolve(this.sandbox);
      },
    };
  }

  /**
   * Handles the tool registrar operation.
   *
   * @returns The resulting value.
   */
  private toolRegistrar(): ToolBatchRegistrar {
    return {
      /**
       * Registers the configured value.
       *
       * @param context The context input.
       * @param registration The registration input.
       * @returns The resulting value.
       */
      register: async (
        context: Ro<SetupContext>,
        registration: Ro<RegistrationContext>,
      ): Promise<Disposable> => {
        await Promise.resolve();
        this.registerCalls.push({ context, registration });
        return this.handle();
      },
    };
  }
}
