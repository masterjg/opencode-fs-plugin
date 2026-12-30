import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '@/core/errors/fs-error.js';
import type { WriteOptions as OutputWriteOptions } from '@/core/fs/output/write-options.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import type { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { SandboxOutputTargetResolver } from '@/core/fs/output/sandbox-output-target-resolver.js';

/**
 * Safe output writer composing boundary, target, open, and data services.
 */
export class SafeOutputWriter implements OutputWriter {
  private readonly dependencies: Ro<OutputWriterDependencies>;

  private readonly targetResolvers: WeakMap<Ro<Sandbox>, SandboxOutputTargetResolver> = new WeakMap<
    Ro<Sandbox>,
    SandboxOutputTargetResolver
  >();

  /**
   * Creates the safe output writer instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<OutputWriterDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the boundary operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public boundary(full: string): string {
    return this.dependencies.boundaryResolver.resolve(full);
  }

  /**
   * Opens the configured value.
   *
   * @param full The full input.
   * @param append The append input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public async open(full: string, append?: boolean, mode?: number): Promise<FileHandle> {
    return await this.dependencies.opener.open(
      full,
      append,
      mode,
    );
  }

  /**
   * Resolves the configured value.
   *
   * @param sandbox The sandbox input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolve(sandbox: Ro<Sandbox>, target: string): Promise<ResolvedTarget> {
    let resolver: SandboxOutputTargetResolver | undefined = this.targetResolvers.get(sandbox);
    if (typeof resolver === 'undefined') {
      resolver = new SandboxOutputTargetResolver(sandbox);
      this.targetResolvers.set(sandbox, resolver);
    }
    return await resolver.resolve(target);
  }

  /**
   * Writes the configured value.
   *
   * @param full The full input.
   * @param data The data input.
   * @param options The options input.
   */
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

  /**
   * Handles the rethrow operation.
   *
   * @param error The error input.
   */
  private rethrow(error: unknown): never {
    if (FsError.is(error)) {
      throw error;
    }
    throw this.dependencies.errors.from(error);
  }
}

/**
 * Collaborators required by the safe output writer.
 */
interface OutputWriterDependencies {
  readonly abortChecker: Ro<AbortSignalChecking>;
  readonly boundaryResolver: Ro<ParentDirectoryBoundaryResolver>;
  readonly dataWriter: Ro<BufferOrStreamDataWriter>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly opener: Ro<RuntimeOutputFileOpener>;
}
