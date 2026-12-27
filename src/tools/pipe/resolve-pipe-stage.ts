import type { AnyTool } from '@/core/contracts/any-tool.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorCode } from '@/core/support/errors/fs-error-code.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import type { PipeStageResolver } from '@/tools/pipe/pipe-stage-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const UNSUPPORTED: FsErrorCode = 'unsupported';

/** Resolves pipe stage names and rejects unknown tools. */
export class PipeStageToolResolver implements PipeStageResolver {
  private readonly unsupportedCode: FsErrorCode = UNSUPPORTED;

  public resolve(catalog: Ro<PipeCatalog>, name: string): Ro<AnyTool> {
    const tool: Ro<AnyTool> | undefined = catalog.resolve(name);
    if (typeof tool === 'undefined') {
      throw new FsError(`Unknown pipe stage: ${name}`, this.unsupportedCode);
    }
    return tool;
  }
}
