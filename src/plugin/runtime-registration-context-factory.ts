import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import type { CommandOptionResolver } from '@/core/environment/command-option-resolver.js';
import type { Resolver as ConcurrencyResolver } from '@/core/runtime/concurrency/resolver.js';
import {
  PermissionGateFactory as HostPermissionGateFactory,
} from '@/core/permissions/host/permission-gate-factory.js';
import {
  PermissionRulesReader as HostPermissionRulesReader,
} from '@/core/permissions/host/permission-rules-reader.js';
import type { Factory as JobManagerFactory } from '@/core/jobs/manager/factory.js';
import { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Sources as PermissionRuleSources } from '@/core/permissions/rule/sources.js';
import type { ProjectRootLocator } from '@/core/sandbox/workspace/project-root-locator.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { RegistrationContextFactory } from '@/plugin/registration-context-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';
import type { SetupContext } from '@/plugin/setup-context.js';

/**
 * Builds plugin-scoped registrations from validated host configuration.
 */
export class RuntimeRegistrationContextFactory implements RegistrationContextFactory {
  private readonly services: {
    readonly commandOptions: CommandOptionResolver;
    readonly concurrency: ConcurrencyResolver;
    readonly jobs: JobManagerFactory;
    readonly projectRootLocator: ProjectRootLocator;
    readonly runtime: Ro<Runtime>;
  };

  /**
   * Creates the runtime registration context factory instance.
   *
   * @param commandOptions The command options input.
   * @param concurrency The concurrency input.
   * @param jobs The jobs input.
   * @param projectRootLocator The project root locator input.
   * @param runtime The runtime input.
   */
  public constructor(
    commandOptions: CommandOptionResolver,
    concurrency: ConcurrencyResolver,
    jobs: JobManagerFactory,
    projectRootLocator: ProjectRootLocator,
    runtime: Ro<Runtime>,
  ) {
    this.services = {
      commandOptions,
      concurrency,
      jobs,
      projectRootLocator,
      runtime,
    };
  }

  /**
   * Handles the permission sources operation.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  private static permissionSources(context: Ro<SetupContext>): Ro<PermissionRuleSources> {
    const sources: {
      agent?: AgentInfoSource;
      location: Ro<{ readonly directory: string }>;
      session?: SessionInfoSource;
    } = { location: context.location };
    if (typeof context.agent !== 'undefined') {
      sources.agent = context.agent;
    }
    if (typeof context.session !== 'undefined') {
      sources.session = context.session;
    }
    return sources;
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
    const concurrency: number = this.services.concurrency.resolve(
      context.options.concurrency,
    );
    const jobs = this.services.jobs.create(
      typeof context.options.jobDir === 'string' ? { dir: context.options.jobDir } : {},
    );
    return {
      commandEnvFiles: this.services.commandOptions.envFiles(
        context.options.commandEnvFiles,
        sandbox.root,
      ),
      commandEnvVars: this.services.commandOptions.envVars(context.options.commandEnvVars),
      commandPaths: await this.services.commandOptions.commandPaths(
        context.options.commandPaths,
        sandbox.root,
        concurrency,
      ),
      concurrency,
      jobs,
      permissionGates: this.permissionGates(context, sandbox),
      runtime: this.services.runtime,
      sandbox,
      tasks: new BoundedConcurrencyController(concurrency),
    };
  }

  /**
   * Handles the permission gates operation.
   *
   * @param context The context input.
   * @param sandbox The sandbox input.
   * @returns The resulting value.
   */
  private permissionGates(
    context: Ro<SetupContext>,
    sandbox: Ro<Sandbox>,
  ): HostPermissionGateFactory {
    const sources: Ro<PermissionRuleSources> = RuntimeRegistrationContextFactory
      .permissionSources(context);
    return new HostPermissionGateFactory(new PermissionGateServices(
      context.permission,
      this.services.projectRootLocator,
      (full: string): string => sandbox.resource(full),
      new HostPermissionRulesReader(sources),
    ));
  }
}
