import * as path from 'node:path';
import { DefaultSandbox } from './default-sandbox.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import { FsError } from '../support/errors/fs-error.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';
import type { Sandbox } from './sandbox.js';
import type { SandboxFactory } from './sandbox-factory.js';
import { ZERO } from '../support/numbers/zero.js';

/** Default factory that canonicalizes a sandbox root when it exists. */
export class DefaultSandboxFactory implements SandboxFactory {
  private readonly errors: ErrorNormalizer;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.errors = errors;
    this.runtime = runtime;
  }

  public async create(rawRoot: string): Promise<Sandbox> {
    if (rawRoot.length === ZERO) {
      throw new FsError('Sandbox root is empty.', 'empty');
    }
    const lexicalRoot: string = path.resolve(rawRoot);
    let root: string;
    try {
      root = await this.runtime.fs.realpath(lexicalRoot);
    } catch {
      root = lexicalRoot;
    }
    return new DefaultSandbox(
      this.runtime,
      this.errors,
      root,
      lexicalRoot,
    );
  }
}
