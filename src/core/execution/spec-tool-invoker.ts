import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { BackgroundRequest } from '@/core/execution/background-request.js';
import type { BackgroundResult } from '@/core/execution/background-result.js';
import type { CodedError } from '@/core/errors/coded-error.js';
import type { InvocationServices } from '@/core/execution/invocation-services.js';
import type { JobBackgroundRunner } from '@/core/execution/background/job-background-runner.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';
import type { Invoker as ToolInvoker } from '@/core/contracts/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Validates, authorizes, executes, and renders one specification tool call.
 */
export class SpecToolInvoker implements ToolInvoker {
  private readonly dependencies: Ro<SpecToolInvokerDependencies>;

  /**
   * Creates the spec tool invoker instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<SpecToolInvokerDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the invoke operation.
   *
   * @param tool The tool input.
   * @param input The input argument.
   * @param context The context input.
   * @returns The resulting value.
   */
  public async invoke(
    tool: Ro<AnyTool>,
    input: unknown,
    context: Ro<ToolExecutionContext>,
  ): Promise<RenderedResult> {
    try {
      const schema = this.dependencies.decorator.decorate(tool.schema);
      const parsed: never = this.dependencies.parser.parse<never>(
        schema,
        input,
        `${tool.name} input`,
      );
      if (this.dependencies.detector.isBackground(parsed)) {
        return await this.invokeBackground(
          tool,
          parsed,
          context,
        );
      }
      return await this.runForeground(
        tool,
        parsed,
        context,
        context.signal,
      );
    } catch (error: unknown) {
      const mapped: CodedError = this.dependencies.errorMapper.map(error);
      return this.dependencies.renderer.renderError(mapped, mapped.code === 'outside');
    }
  }

  /**
   * Executes the configured value.
   *
   * @param tool The tool input.
   * @param parsed The parsed input.
   * @param call The call input.
   * @returns The resulting value.
   */
  private async execute(
    tool: Ro<AnyTool>,
    parsed: never,
    call: Ro<{
      readonly context: Ro<ToolExecutionContext>;
      readonly signal: Ro<AbortSignal>;
    }>,
  ): Promise<ToolResult> {
    const ctx: Ro<RunContext> = this.runContext(tool, call);
    return await tool.run(
      ctx,
      parsed,
      {},
    );
  }

  /**
   * Handles the invoke background operation.
   *
   * @param tool The tool input.
   * @param parsed The parsed input.
   * @param context The context input.
   * @returns The resulting value.
   */
  private async invokeBackground(
    tool: Ro<AnyTool>,
    parsed: never,
    context: Ro<ToolExecutionContext>,
  ): Promise<RenderedResult> {
    const request: Ro<BackgroundRequest> = {
      owner: context.sessionID,

      /**
       * Runs the configured value.
       *
       * @param signal The signal input.
       * @returns The resulting value.
       */
      run: async (signal: Ro<AbortSignal>): Promise<RenderedResult> => await this.runForeground(
        tool,
        parsed,
        context,
        signal,
      ),
      tool: tool.name,
    };
    const started: BackgroundResult = await this.dependencies.background.start(request);
    return started.rendered;
  }

  /**
   * Runs the context.
   *
   * @param tool The tool input.
   * @param call The call input.
   * @returns The resulting value.
   */
  private runContext(
    tool: Ro<AnyTool>,
    call: Ro<{
      readonly context: Ro<ToolExecutionContext>;
      readonly signal: Ro<AbortSignal>;
    }>,
  ): Ro<RunContext> {
    const identity: Ro<PermissionContext> = {
      agent: call.context.agent,
      id: call.context.id,
      messageID: call.context.messageID,
      sessionID: call.context.sessionID,
    };
    const gates = this.dependencies.registration.permissionGates;
    const permissionFor = gates.gateFor.bind(gates, identity);
    const permission: PermissionGate = permissionFor(`fs_${tool.name}`);
    return {
      ...this.dependencies.registration,
      agent: call.context.agent,
      id: call.context.id,
      messageID: call.context.messageID,
      permission,
      permissionFor,
      sessionID: call.context.sessionID,
      signal: call.signal,
      tmpdir: this.dependencies.registration.runtime.tmpdir(),
    };
  }

  /**
   * Runs the foreground.
   *
   * @param tool The tool input.
   * @param parsed The parsed input.
   * @param context The context input.
   * @param signal The signal input.
   * @returns The resulting value.
   */
  private async runForeground(
    tool: Ro<AnyTool>,
    parsed: never,
    context: Ro<ToolExecutionContext>,
    signal: Ro<AbortSignal>,
  ): Promise<RenderedResult> {
    const result: ToolResult = await this.execute(
      tool,
      parsed,
      {
        context,
        signal,
      },
    );
    return this.dependencies.renderer.render(result);
  }
}

/**
 * Collaborators required by the specification tool invoker.
 */
interface SpecToolInvokerDependencies extends InvocationServices {
  readonly background: Ro<JobBackgroundRunner>;
  readonly registration: Ro<RegistrationContext>;
}
