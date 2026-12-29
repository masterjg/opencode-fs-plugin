import * as path from 'node:path';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Normalizer as ErrorNormalizer } from '../../support/errors/normalizer.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Sandbox } from './sandbox.js';
import type { Factory as SandboxFactory } from './factory.js';
import { SymlinkAwareSandbox } from './symlink-aware-sandbox.js';

/** Factory that canonicalizes an existing sandbox root. */
export class CanonicalSandboxFactory extends RuntimeService implements SandboxFactory {
  private readonly errors: ErrorNormalizer;

  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    super(runtime);
    this.errors = errors;
  }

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
