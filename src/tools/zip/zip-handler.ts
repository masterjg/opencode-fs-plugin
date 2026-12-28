import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipArchiveCreating } from './zip-archive-creating.js';
import { ZipArchiveCreator } from './zip-archive-creator.js';
import type { ZipInput } from './zip-input.js';

/** Handler implementing the `zip` tool. */
export class ZipHandler implements ToolHandler<ZipInput> {
  private readonly creator: Ro<ZipArchiveCreating> = new ZipArchiveCreator();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<ZipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.creator.create(
      ctx,
      input,
      io,
    );
  }
}
