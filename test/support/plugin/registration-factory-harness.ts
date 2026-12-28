import type { CommandOptionResolver } from '@/core/environment/command-option-resolver.js';
import type { ConcurrencyResolver } from '@/core/runtime/concurrency/concurrency-resolver.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import type { EnvFileSource } from '@/core/environment/env-file/env-file-source.js';
import type { JobManagerFactory } from '@/core/jobs/job-manager-factory.js';
import type { JobManagerOptions } from '@/core/jobs/job-manager-options.js';
import type { PermissionAssert } from '@/core/permissions/permission-assert.js';
import type { PermissionAssertInput } from '@/core/permissions/permission-assert-input.js';
import type { ProjectRootLocator } from '@/core/sandbox/project-root-locator.js';
import { RecordingPermissionAssert } from '@support/permissions/recording-permission-assert.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeRegistrationContextFactory } from '@/plugin/runtime-registration-context-factory.js';
import type {
  RuntimeRegistrationContextFactoryDependencies,
} from '@/plugin/runtime-registration-context-factory-dependencies.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Harness recording calls made while building a runtime registration context. */
export class RegistrationFactoryHarness {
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

  public constructor(runtime: Ro<Runtime>) {
    this.services = { runtime };
  }

  public async create(
    context: Ro<SetupContext>,
    sandbox: Ro<Sandbox>,
  ): Promise<RegistrationContext> {
    return await new RuntimeRegistrationContextFactory(this.dependencies()).create(
      context,
      sandbox,
    );
  }

  public permission(): PermissionAssert {
    return this.permissionAssert;
  }

  private commandOptions(): CommandOptionResolver {
    return {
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
      envFiles: (value: unknown, root: string): readonly EnvFileSource[] => {
        this.envFiles.push({ root, value });
        return [{ index: ZERO, path: '/env-file' }];
      },
      envVars: (value: unknown): Readonly<Record<string, string>> => {
        this.envVars.push(value);
        return { alpha: 'beta' };
      },
    };
  }

  private concurrencyResolver(): ConcurrencyResolver {
    return {
      auto: (): number => {
        throw new Error('auto is unused');
      },
      resolve: (value: unknown): number => {
        this.concurrency.push(value);
        return TWO;
      },
    };
  }

  private dependencies(): RuntimeRegistrationContextFactoryDependencies {
    return {
      commandOptions: this.commandOptions(),
      concurrency: this.concurrencyResolver(),
      jobs: this.jobFactory(),
      projectRootLocator: this.projectRootLocator(),
      runtime: this.services.runtime,
    };
  }

  private jobFactory(): JobManagerFactory {
    return {
      create: (options: Ro<JobManagerOptions> = {}): DisposableJobManager => {
        this.jobOptions.push(options);
        return this.jobManager;
      },
    };
  }

  private projectRootLocator(): ProjectRootLocator {
    return {
      find: async (directory: string): Promise<string> => {
        this.find.push(directory);
        return await Promise.resolve('/repo-root');
      },
    };
  }
}
