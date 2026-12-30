import type { AnyTool } from '@/core/contracts/any-tool.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import type { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import type { Ro } from '@/core/readonly/ro.js';

const UNSUPPORTED: FsErrorCode = 'unsupported';

/**
 * Resolves pipe stage names and rejects unknown tools.
 */
export class ToolResolver {
  private readonly unsupportedCode: FsErrorCode = UNSUPPORTED;

  /**
   * Resolves the configured value.
   *
   * @param catalog The catalog input.
   * @param name The name input.
   * @returns The resulting value.
   */
  public resolve(catalog: PipeToolRegistry, name: string): Ro<AnyTool> {
    const tool: Ro<AnyTool> | undefined = catalog.resolve(name);
    if (typeof tool === 'undefined') {
      throw new FsError(`Unknown pipe stage: ${name}`, this.unsupportedCode);
    }
    return tool;
  }
}
