import type { SignalChecking as AbortSignalChecking } from '../../runtime/abort/signal-checking.js';
import type { BufferOrStreamDataWriter } from './buffer-or-stream-data-writer.js';
import type { Normalizer as ErrorNormalizer } from '../../support/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '../../support/errors/fs-error.js';
import type { WriteOptions as OutputWriteOptions } from './write-options.js';
import type { Writer as OutputWriter } from './writer.js';
import type { ParentDirectoryBoundaryResolver } from './parent-directory-boundary-resolver.js';
import type { ResolvedTarget } from '../../sandbox/targets/resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { RuntimeOutputFileOpener } from './runtime-output-file-opener.js';
import type { Sandbox } from '../../sandbox/lifecycle/sandbox.js';
import { SandboxOutputTargetResolver } from './sandbox-output-target-resolver.js';

/** Safe output writer composing boundary, target, open, and data services. */
export class SafeOutputWriter implements OutputWriter {
  private readonly dependencies: Ro<OutputWriterDependencies>;

  private readonly targetResolvers: WeakMap<Ro<Sandbox>, SandboxOutputTargetResolver> = new WeakMap<
    Ro<Sandbox>,
    SandboxOutputTargetResolver
  >();

  public constructor(dependencies: Ro<OutputWriterDependencies>) {
    this.dependencies = dependencies;
  }

  public boundary(full: string): string {
    return this.dependencies.boundaryResolver.resolve(full);
  }

  public async open(full: string, append?: boolean, mode?: number): Promise<FileHandle> {
    return await this.dependencies.opener.open(
      full,
      append,
      mode,
    );
  }

  public async resolve(sandbox: Ro<Sandbox>, target: string): Promise<ResolvedTarget> {
    let resolver: SandboxOutputTargetResolver | undefined = this.targetResolvers.get(sandbox);
    if (typeof resolver === 'undefined') {
      resolver = new SandboxOutputTargetResolver(sandbox);
      this.targetResolvers.set(sandbox, resolver);
    }
    return await resolver.resolve(target);
  }

  public async write(
    full: string,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    options: Ro<OutputWriteOptions> = {},
  ): Promise<void> {
    this.dependencies.abortChecker.check(options.signal);
    let handle: FileHandle | undefined;
    try {
      handle = await this.dependencies.opener.open(
        full,
        options.append,
        options.mode,
      );
      await this.dependencies.dataWriter.write(
        handle,
        data,
        options.signal,
      );
      if (typeof options.finalMode !== 'undefined') {
        await handle.chmod(options.finalMode);
      }
    } catch (error: unknown) {
      this.rethrow(error);
    } finally {
      await handle?.close();
    }
  }

  private rethrow(error: unknown): never {
    if (FsError.is(error)) {
      throw error;
    }
    throw this.dependencies.errors.from(error);
  }
}

/** Collaborators required by the safe output writer. */
interface OutputWriterDependencies {
  readonly abortChecker: Ro<AbortSignalChecking>;
  readonly boundaryResolver: Ro<ParentDirectoryBoundaryResolver>;
  readonly dataWriter: Ro<BufferOrStreamDataWriter>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly opener: Ro<RuntimeOutputFileOpener>;
}
