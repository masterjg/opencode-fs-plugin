import type { Disposable } from '@/core/contracts/disposable.js';
import { ToolRegistrar as HostToolRegistrar } from '@/plugin/host/tool-registrar.js';
import type { InvocationServices } from '@/core/execution/invocation-services.js';
import { JobBackgroundRunner } from '@/core/execution/background/job-background-runner.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import { SpecToolInvoker } from '@/core/execution/spec-tool-invoker.js';
import type { BatchRegistrar as ToolBatchRegistrar } from '@/plugin/tool/batch-registrar.js';
import type { Catalog as ToolCatalog } from '@/core/contracts/tool/catalog.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';

/**
 * Registers the namespace and every catalog tool through one editor transform.
 */
export class CatalogToolBatchRegistrar implements ToolBatchRegistrar {
  private readonly dependencies: Ro<ToolBatchRegistrarDependencies>;

  /**
   * Creates the catalog tool batch registrar instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ToolBatchRegistrarDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Registers the configured value.
   *
   * @param context The context input.
   * @param registration The registration input.
   * @returns The resulting value.
   */
  public async register(
    context: Ro<SetupContext>,
    registration: Ro<RegistrationContext>,
  ): Promise<Disposable> {
    return await context.tool.transform((editor: Ro<ToolEditorWriter>): void => {
      editor.namespace({
        description: 'Linux-style filesystem and text tools with native command semantics.',
        name: 'fs',
      });
      const invoker: SpecToolInvoker = new SpecToolInvoker({
        background: new JobBackgroundRunner({ jobs: registration.jobs }),
        decorator: this.dependencies.decorator,
        detector: this.dependencies.detector,
        errorMapper: this.dependencies.errorMapper,
        parser: this.dependencies.parser,
        registration,
        renderer: this.dependencies.renderer,
      });
      const registrar: HostToolRegistrar = new HostToolRegistrar({
        decorator: this.dependencies.decorator,
        editor,
        invoker,
      });
      for (const tool of this.dependencies.catalog.all()) {
        registrar.register(tool);
      }
    });
  }
}

/**
 * Collaborators required by the full catalog registration step.
 */
interface ToolBatchRegistrarDependencies extends InvocationServices {
  readonly catalog: Ro<ToolCatalog>;
}
