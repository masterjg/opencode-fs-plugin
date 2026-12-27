import { BoundedConcurrencyController } from '../core/runtime/concurrency/bounded-concurrency-controller.js';
import { HostPermissionGateFactory } from '../core/permissions/host-permission-gate-factory.js';
import { HostPermissionRulesReader } from '../core/permissions/host-permission-rules-reader.js';
import type { PermissionRuleSources } from '../core/permissions/permission-rule-sources.js';
import type { RegistrationContext } from '../core/contracts/registration-context.js';
import type { RegistrationContextFactory } from './registration-context-factory.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type {
  RuntimeRegistrationContextFactoryDependencies,
} from './runtime-registration-context-factory-dependencies.js';
import type { Sandbox } from '../core/sandbox/sandbox.js';
import type { SetupContext } from './setup-context.js';

/** Builds plugin-scoped registrations from validated host configuration. */
export class RuntimeRegistrationContextFactory implements RegistrationContextFactory {
  private readonly dependencies: Ro<RuntimeRegistrationContextFactoryDependencies>;

  public constructor(dependencies: Ro<RuntimeRegistrationContextFactoryDependencies>) {
    this.dependencies = dependencies;
  }

  private static permissionSources(context: Ro<SetupContext>): Ro<PermissionRuleSources> {
    const sources: {
      agent?: unknown;
      location: Ro<{ readonly directory: string }>;
      session?: unknown;
    } = { location: context.location };
    if (typeof context.agent !== 'undefined') {
      sources.agent = context.agent;
    }
    if (typeof context.session !== 'undefined') {
      sources.session = context.session;
    }
    return sources;
  }

  public async create(
    context: Ro<SetupContext>,
    sandbox: Ro<Sandbox>,
  ): Promise<RegistrationContext> {
    const concurrency: number = this.dependencies.concurrency.resolve(
      context.options.concurrency,
    );
    const jobs = this.dependencies.jobs.create(
      typeof context.options.jobDir === 'string' ? { dir: context.options.jobDir } : {},
    );
    return {
      commandEnvFiles: this.dependencies.commandOptions.envFiles(
        context.options.commandEnvFiles,
        sandbox.root,
      ),
      commandEnvVars: this.dependencies.commandOptions.envVars(context.options.commandEnvVars),
      commandPaths: await this.dependencies.commandOptions.commandPaths(
        context.options.commandPaths,
        sandbox.root,
        concurrency,
      ),
      concurrency,
      jobs,
      permissionGates: this.permissionGates(context, sandbox),
      runtime: this.dependencies.runtime,
      sandbox,
      tasks: new BoundedConcurrencyController(concurrency),
    };
  }

  private permissionGates(
    context: Ro<SetupContext>,
    sandbox: Ro<Sandbox>,
  ): HostPermissionGateFactory {
    const sources: Ro<PermissionRuleSources> = RuntimeRegistrationContextFactory
      .permissionSources(context);
    return new HostPermissionGateFactory({
      assertPermission: context.permission,
      projectRootLocator: this.dependencies.projectRootLocator,
      rulesReader: new HostPermissionRulesReader(sources),
      sandboxResource: (full: string): string => sandbox.resource(full),
    });
  }
}
