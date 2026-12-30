import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Reader as IdentityReader } from '@/tools/system/id/identity/reader.js';
import type { State as IdentityState } from '@/tools/system/id/identity/state.js';
import { TextFormatter as IdentityTextFormatter } from '@/tools/system/id/identity/text-formatter.js';
import type { Input as IdInput } from '@/tools/system/id/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SystemIdentityReader } from '@/tools/system/id/system-identity-reader.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const GROUP_ONLY = 'group';

const USER_ONLY = 'user';

/**
 * Executes the `id` tool using an injectable identity reader.
 */
export class Handler implements ToolHandler<IdInput> {
  private readonly formatter: IdentityTextFormatter = new IdentityTextFormatter();

  private readonly reader: Ro<IdentityReader> | undefined;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the handler instance.
   *
   * @param reader The reader input.
   */
  public constructor(reader?: Ro<IdentityReader>) {
    this.reader = reader;
  }

  /**
   * Handles the only metadata operation.
   *
   * @param only The only input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private static onlyMetadata(
    only: NonNullable<IdInput['only']>,
    state: Ro<IdentityState>,
  ): Readonly<Record<string, unknown>> {
    if (only === USER_ONLY) {
      return { uid: state.uid };
    }
    if (only === GROUP_ONLY) {
      return { gid: state.gid };
    }
    return { groups: state.groups };
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<IdInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const state: IdentityState = await this.currentReader(ctx).read();
    if (typeof input.only === 'undefined') {
      return this.results.text(
        this.formatter.full(state),
        {
          gid: state.gid,
          groups: state.groups,
          uid: state.uid,
        },
      );
    }
    return this.results.text(
      this.formatter.only(input.only, state),
      Handler.onlyMetadata(input.only, state),
    );
  }

  /**
   * Handles the current reader operation.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private currentReader(ctx: Ro<RunContext>): Ro<IdentityReader> {
    return typeof this.reader === 'undefined' ? new SystemIdentityReader(ctx.runtime) : this.reader;
  }
}
