import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IdentityFormatter } from './identity-formatter.js';
import type { IdentityReader } from './identity-reader.js';
import type { IdentityState } from './identity-state.js';
import { IdentityTextFormatter } from './identity-text-formatter.js';
import type { IdInput } from './id-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SystemIdentityReader } from './system-identity-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const GROUP_ONLY = 'group';
const USER_ONLY = 'user';

/** Executes the `id` tool using an injectable identity reader. */
export class IdHandler implements ToolHandler<IdInput> {
  private readonly formatter: Ro<IdentityFormatter> = new IdentityTextFormatter();

  private readonly reader: Ro<IdentityReader> | undefined;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(reader?: Ro<IdentityReader>) {
    this.reader = reader;
  }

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
      IdHandler.onlyMetadata(input.only, state),
    );
  }

  private currentReader(ctx: Ro<RunContext>): Ro<IdentityReader> {
    return typeof this.reader === 'undefined' ? new SystemIdentityReader(ctx.runtime) : this.reader;
  }
}
