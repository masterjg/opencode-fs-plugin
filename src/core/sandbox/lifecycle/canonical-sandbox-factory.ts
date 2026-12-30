import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Factory as SandboxFactory } from '@/core/sandbox/lifecycle/factory.js';
import { SymlinkAwareSandbox } from '@/core/sandbox/lifecycle/symlink-aware-sandbox.js';

/**
 * Factory that canonicalizes an existing sandbox root.
 */
export class CanonicalSandboxFactory extends RuntimeService implements SandboxFactory {
  private readonly errors: ErrorNormalizer;

  /**
   * Creates the canonical sandbox factory instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    super(runtime);
    this.errors = errors;
  }

  /**
   * Creates the configured value.
   *
   * @param rawRoot The raw root input.
   * @returns The resulting value.
   */
  public async create(rawRoot: string): Promise<Sandbox> {
    if (rawRoot.length === CollectionSizes.empty) {
      throw new FsError('Sandbox root is empty.', 'empty');
    }
    const lexicalRoot: string = path.resolve(rawRoot);
    let root: string;
    try {
      root = await this.runtime.fs.realpath(lexicalRoot);
    } catch {
      root = lexicalRoot;
    }
    return new SymlinkAwareSandbox(
      this.runtime,
      this.errors,
      root,
      lexicalRoot,
    );
  }
}
