import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import {
  FlagSchemaDecorator as BackgroundFlagSchemaDecorator,
} from '@/core/execution/background/flag-schema-decorator.js';
import { BinaryAwareResultRenderer } from '@/core/execution/binary-aware-result-renderer.js';
import { BundledToolCatalog } from '@/plugin/bundled-tool-catalog.js';
import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import { CatalogToolBatchRegistrar } from '@/plugin/catalog-tool-batch-registrar.js';
import { DeduplicatedEnvFileSourceResolver } from '@/core/environment/deduplicated-env-file-source-resolver.js';
import type { Disposable } from '@/core/contracts/disposable.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsPlugin } from '@/plugin/fs-plugin.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { OptionsContext } from '@/plugin/options-context.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Plugin } from '@opencode/plugin';
import type { PluginEntrypoint } from '@/plugin/plugin-entrypoint.js';
import { ProjectSandboxRootResolver } from '@/plugin/project-sandbox-root-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import { JobManagerFactory as RuntimeJobManagerFactory } from '@/core/jobs/runtime/job-manager-factory.js';
import { RuntimeRegistrationContextFactory } from '@/plugin/runtime-registration-context-factory.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';
import { SystemRuntime } from '@/core/runtime/system-runtime.js';
import type { EditorHost as ToolEditorHost } from '@/plugin/tool/editor-host.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';
import { TrustedCommandPathResolver } from '@/core/environment/trusted-command-path-resolver.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';
import { ValidatedCommandOptionResolver } from '@/core/environment/validated-command-option-resolver.js';
import { VcsMarkerProjectRootLocator } from '@/core/sandbox/workspace/vcs-marker-project-root-locator.js';

interface HostSetupContext extends OptionsContext {
  readonly agent?: AgentInfoSource;
  readonly location: {
    readonly directory: string;
    readonly project: { readonly canonical: string };
  };
  readonly permission: Ro<PermissionAssert>;
  readonly session?: SessionInfoSource;
  readonly tool: Ro<ToolEditorHost>;
}

const PLUGIN_ID = 'opencode-fs-plugin';

/**
 * OpenCode plugin entrypoint assembling runtime dependencies and tool registration.
 */
export class OpencodePlugin implements Plugin.Plugin {
  public readonly id: string = PLUGIN_ID;

  private readonly plugin: Ro<PluginEntrypoint>;

  /**
   * Creates the opencode plugin instance.
   *
   * @param plugin The plugin input.
   */
  public constructor(plugin?: Ro<PluginEntrypoint>) {
    this.plugin = plugin ?? OpencodePlugin.createPlugin();
    this.setup = this.setup.bind(this);
  }

  /**
   * Handles the command options operation.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   * @returns The resulting value.
   */
  private static commandOptions(
    runtime: Ro<SystemRuntime>,
    errors: Ro<ErrnoErrorNormalizer>,
  ): ValidatedCommandOptionResolver {
    const entries: StrictOptionEntryParser = new StrictOptionEntryParser();
    return new ValidatedCommandOptionResolver({
      envFileResolver: new DeduplicatedEnvFileSourceResolver(entries),
      envVarsResolver: new ValidatedCommandEnvVarsResolver(new ShellEnvNameValidator()),
      pathResolver: new TrustedCommandPathResolver({
        entries,
        errors,
        runtime,
      }),
    });
  }

  /**
   * Creates the plugin.
   *
   * @returns The resulting value.
   */
  private static createPlugin(): FsPlugin {
    const runtime = new SystemRuntime();
    const errors = new ErrnoErrorNormalizer();
    const jobs = new RuntimeJobManagerFactory({ errors, runtime });
    const builder = new TypeBoxSchemaBuilder();
    const rootResolver = new ProjectSandboxRootResolver();
    return new FsPlugin(
      rootResolver,
      new CanonicalSandboxFactory(runtime, errors),
      new RuntimeRegistrationContextFactory(
        OpencodePlugin.commandOptions(runtime, errors),
        new EnvironmentConcurrencyResolver(runtime),
        jobs,
        new VcsMarkerProjectRootLocator(runtime),
        runtime,
      ),
      new CatalogToolBatchRegistrar({
        catalog: new BundledToolCatalog(),
        decorator: new BackgroundFlagSchemaDecorator(builder),
        detector: new BackgroundFlagDetector(),
        errorMapper: new NormalizingErrorMapper(errors),
        parser: new TypeBoxSchemaParser(),
        renderer: new BinaryAwareResultRenderer(),
      }),
    );
  }

  /**
   * Handles the permission assert operation.
   *
   * @param permission The permission input.
   * @returns The resulting value.
   */
  private static permissionAssert(permission: Ro<PermissionAssert>): PermissionAssert {
    return {
      /**
       * Asserts the configured value.
       *
       * @param request The request input.
       */
      assert: async (request: Ro<PermissionAssertInput>): Promise<void> => {
        await permission.assert({
          action: request.action,
          agent: request.agent,
          resources: [...request.resources],
          save: [...request.save],
          sessionID: request.sessionID,
          source: {
            id: request.source.id,
            messageID: request.source.messageID,
            type: 'tool',
          },
        });
      },
    };
  }

  /**
   * Handles the setup context operation.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  private static setupContext(context: Ro<HostSetupContext>): SetupContext {
    const agent: AgentInfoSource | undefined = context.agent;
    const session: SessionInfoSource | undefined = context.session;
    return {
      ...typeof agent === 'undefined' ? {} : { agent },
      location: {
        directory: context.location.directory,
        project: { canonical: context.location.project.canonical },
      },
      options: context.options,
      permission: OpencodePlugin.permissionAssert(context.permission),
      ...typeof session === 'undefined' ? {} : { session },
      tool: {
        /**
         * Handles the transform operation.
         *
         * @param callback The callback input.
         * @returns The resulting value.
         */
        transform: async (
          callback: (editor: Ro<ToolEditorWriter>) => void,
        ): Promise<Disposable> => await context.tool.transform((editor): void => {
          callback(editor);
        }),
      },
    };
  }

  /**
   * Handles the setup operation.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  public async setup(context: Ro<HostSetupContext>): Promise<Plugin.Cleanup> {
    const cleanup = await this.plugin.setup(OpencodePlugin.setupContext(context));
    return async (): Promise<void> => await cleanup.dispose();
  }
}
