import type { Options as CopyOptions } from '@/core/fs/copy/policy/options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TreeCopier } from '@/core/fs/copy/operations/tree-copier.js';
import { TreeCopyAssembler } from '@/core/fs/copy/operations/tree-copy-assembler.js';

/** Safe recursive copy service composed from core copy collaborators. */
export class SourceCopier implements TreeCopier {
  private readonly tree: Ro<TreeCopier>;

  public constructor(runtime: Ro<Runtime>) {
    this.tree = new TreeCopyAssembler().create(runtime);
  }

  public async copyTree(source: string, destination: string, options: Ro<CopyOptions>): Promise<number> {
    return await this.tree.copyTree(
      source,
      destination,
      options,
    );
  }
}
