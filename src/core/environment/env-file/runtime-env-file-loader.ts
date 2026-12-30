import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import type { Parser as EnvFileParser } from '@/core/environment/env-file/parser.js';
import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { TextReader as EnvFileTextReader } from '@/core/environment/env-file/text-reader.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const OPEN_FLAGS: number = fsConstants.O_RDONLY
  + fsConstants.O_NOFOLLOW
  + fsConstants.O_NONBLOCK;

type EnvFileResult =
  | { readonly entries: Readonly<Record<string, string>>; readonly ok: true }
  | { readonly error: FsError; readonly ok: false };

/**
 * Loads and parses configured env files through injected access services.
 */
export class RuntimeEnvFileLoader {
  private readonly dependencies: Ro<EnvFileLoaderDependencies>;

  /**
   * Creates the runtime env file loader instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<EnvFileLoaderDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Loads the configured value.
   *
   * @param file The file input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async load(file: string, label: string): Promise<Readonly<Record<string, string>>> {
    const real: string = await this.realPath(file, label);
    const handle: FileHandle = await this.openHandle(real, label);
    try {
      const text: string = await this.dependencies.textReader.read(handle, label);
      return this.dependencies.parser.parse(text, label);
    } finally {
      await handle.close();
    }
  }

  /**
   * Loads the all.
   *
   * @param sources The sources input.
   * @param concurrency The concurrency input.
   * @param signal The signal input.
   * @returns The resulting value.
   */
  public async loadAll(
    sources: readonly EnvFileSource[],
    concurrency: number,
    signal: Ro<AbortSignal>,
  ): Promise<Readonly<Record<string, string>>> {
    const controller: BoundedConcurrencyController = new BoundedConcurrencyController(concurrency);
    const results: readonly EnvFileResult[] = await controller.map({
      items: sources,

      /**
       * Handles the mapper operation.
       *
       * @param source The source input.
       * @returns The resulting value.
       */
      mapper: async (source: EnvFileSource): Promise<EnvFileResult> => await this.loadResult(source),
      signal,
    });
    const merged: Map<string, string> = new Map<string, string>();
    for (const result of results) {
      if (!result.ok) {
        throw result.error;
      }
      const entries: readonly (readonly [string, string])[] = Object.entries(result.entries);
      for (const [name, value] of entries) {
        merged.set(name, value);
      }
    }
    return Object.fromEntries(merged);
  }

  /**
   * Loads the result.
   *
   * @param source The source input.
   * @returns The resulting value.
   */
  private async loadResult(source: EnvFileSource): Promise<EnvFileResult> {
    const label: string = `commandEnvFiles[${String(source.index)}] ("${source.path}")`;
    try {
      const entries: Readonly<Record<string, string>> = await this.load(source.path, label);
      return { entries, ok: true };
    } catch (error: unknown) {
      const mapped: FsError = FsError.is(error)
        ? error
        : this.dependencies.errors.from(error, 'access');
      return { error: mapped, ok: false };
    }
  }

  /**
   * Opens the handle.
   *
   * @param real The real input.
   * @param label The label input.
   * @returns The resulting value.
   */
  private async openHandle(real: string, label: string): Promise<FileHandle> {
    try {
      return await this.dependencies.runtime.fs.open(real, OPEN_FLAGS);
    } catch (error: unknown) {
      if (this.dependencies.errors.isMissing(error)) {
        throw new FsError(`${label}: env file disappeared while opening.`, 'not-found');
      }
      throw new FsError(
        `${label}: cannot open env file: ${this.dependencies.errors.message(error)}`,
        'access',
      );
    }
  }

  /**
   * Handles the real path operation.
   *
   * @param file The file input.
   * @param label The label input.
   * @returns The resulting value.
   */
  private async realPath(file: string, label: string): Promise<string> {
    try {
      return await this.dependencies.runtime.fs.realpath(file);
    } catch (error: unknown) {
      if (this.dependencies.errors.isMissing(error)) {
        throw new FsError(`${label}: env file not found.`, 'not-found');
      }
      throw new FsError(
        `${label}: cannot resolve env file: ${this.dependencies.errors.message(error)}`,
        'access',
      );
    }
  }
}

/**
 * Collaborators required by the runtime env-file loader.
 */
interface EnvFileLoaderDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly parser: Ro<EnvFileParser>;
  readonly runtime: Ro<Runtime>;
  readonly textReader: Ro<EnvFileTextReader>;
}
