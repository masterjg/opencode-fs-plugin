import type { CommandOptionResolver } from '@/core/environment/command-option-resolver.js';
import type { Resolver as ConcurrencyResolver } from '@/core/runtime/concurrency/resolver.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { Factory as JobManagerFactory } from '@/core/jobs/manager/factory.js';
import type { Options as JobManagerOptions } from '@/core/jobs/manager/options.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { ProjectRootLocator } from '@/core/sandbox/workspace/project-root-locator.js';
import { RecordingPermissionAssert } from '@support/permissions/recording-permission-assert.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import { factoryResolvers as registrationFactoryResolvers } from '@support/plugin/registration/factory-resolvers.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeRegistrationContextFactory } from '@/plugin/runtime-registration-context-factory.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { SetupContext } from '@/plugin/setup-context.js';

/**
 * Harness recording calls made while building a runtime registration context.
 */
export class FactoryHarness {
  public readonly commandPaths: {
    readonly concurrency: number;
    readonly root: string;
    readonly value: unknown;
  }[] = [];

  public readonly concurrency: unknown[] = [];

  public readonly envFiles: {
    readonly root: string;
    readonly value: unknown;
  }[] = [];

  public readonly envVars: unknown[] = [];

  public readonly find: string[] = [];

  public readonly jobManager: DisposableJobManager = new DisposableJobManager();

  public readonly jobOptions: Ro<JobManagerOptions>[] = [];

  public readonly permissionAssert: RecordingPermissionAssert = new RecordingPermissionAssert();

  public readonly permissionRequests: PermissionAssertInput[] = this.permissionAssert.requests;

  private readonly services: { readonly runtime: Ro<Runtime> };

  /**
   * Creates the registration factory harness instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.services = { runtime };
  }

  /**
   * Creates the configured value.
   *
   * @param context The context input.
   * @param sandbox The sandbox input.
   * @returns The resulting value.
   */
  public async create(
    context: Ro<SetupContext>,
    sandbox: Ro<Sandbox>,
  ): Promise<RegistrationContext> {
    return await new RuntimeRegistrationContextFactory(
      this.commandOptions(),
      this.concurrencyResolver(),
      this.jobFactory(),
      this.projectRootLocator(),
      this.services.runtime,
    ).create(context, sandbox);
  }

  /**
   * Handles the permission operation.
   *
   * @returns The resulting value.
   */
  public permission(): PermissionAssert {
    return this.permissionAssert;
  }

  /**
   * Handles the command options operation.
   *
   * @returns The resulting value.
   */
  private commandOptions(): CommandOptionResolver {
    return {
      /**
       * Handles the command paths operation.
       *
       * @param value The value input.
       * @param root The root input.
       * @param concurrency The concurrency input.
       * @returns The resulting value.
       */
      commandPaths: async (
        value: unknown,
        root: string,
        concurrency: number,
      ): Promise<readonly string[]> => {
        this.commandPaths.push({
          concurrency,
          root,
          value,
        });
        return await Promise.resolve(['/bin']);
      },

      /**
       * Handles the env files operation.
       *
       * @param value The value input.
       * @param root The root input.
       * @returns The resulting value.
       */
      envFiles: (value: unknown, root: string): readonly EnvFileSource[] => {
        this.envFiles.push({ root, value });
        return [{ index: SequenceIndexes.first, path: '/env-file' }];
      },

      /**
       * Handles the env vars operation.
       *
       * @param value The value input.
       * @returns The resulting value.
       */
      envVars: (value: unknown): Readonly<Record<string, string>> => {
        this.envVars.push(value);
        return { alpha: 'beta' };
      },
    };
  }

  /**
   * Handles the concurrency resolver operation.
   *
   * @returns The resulting value.
   */
  private concurrencyResolver(): ConcurrencyResolver {
    return registrationFactoryResolvers.concurrencyResolver(
      (value: unknown): void => {
        this.concurrency.push(value);
      },
    );
  }

  /**
   * Handles the job factory operation.
   *
   * @returns The resulting value.
   */
  private jobFactory(): JobManagerFactory {
    return {
      /**
       * Creates the configured value.
       *
       * @param options The options input.
       * @returns The resulting value.
       */
      create: (options: Ro<JobManagerOptions> = {}): DisposableJobManager => {
        this.jobOptions.push(options);
        return this.jobManager;
      },
    };
  }

  /**
   * Handles the project root locator operation.
   *
   * @returns The resulting value.
   */
  private projectRootLocator(): ProjectRootLocator {
    return registrationFactoryResolvers.projectRootLocator(
      (directory: string): void => {
        this.find.push(directory);
      },
    );
  }
}
