import type { Dirent, Stats } from 'node:fs';
import type { ErrorMappingMetadataReader } from '@/core/sandbox/targets/error-mapping-metadata-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';

/**
 * Reads sandbox paths with normalized missing and access errors.
 */
export class SandboxMetadataAccess {
  private readonly context: Ro<SandboxContext>;

  private readonly metadataReader: ErrorMappingMetadataReader;

  /**
   * Creates the sandbox metadata access instance.
   *
   * @param context The context input.
   * @param metadataReader The metadata reader input.
   */
  public constructor(context: Ro<SandboxContext>, metadataReader: ErrorMappingMetadataReader) {
    this.context = context;
    this.metadataReader = metadataReader;
  }

  /**
   * Handles the exists operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async exists(full: string): Promise<boolean> {
    try {
      await this.context.runtime.fs.lstat(full);
      return true;
    } catch (error: unknown) {
      if (this.context.errors.isMissing(error)) {
        return false;
      }
      throw this.context.errors.from(error, 'access');
    }
  }

  /**
   * Handles the lstat operation.
   *
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async lstat(full: string, label?: string): Promise<Stats> {
    return await this.readPath(
      async (target: string): Promise<Stats> => await this.context.runtime.fs.lstat(target),
      full,
      label,
    );
  }

  /**
   * Handles the readdir operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async readdir(full: string): Promise<Dirent[]> {
    try {
      return await this.context.runtime.fs.readdir(full, { withFileTypes: true });
    } catch (error: unknown) {
      throw this.context.errors.from(error, 'access');
    }
  }

  /**
   * Handles the stat operation.
   *
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async stat(full: string, label?: string): Promise<Stats> {
    return await this.readPath(
      async (target: string): Promise<Stats> => await this.context.runtime.fs.stat(target),
      full,
      label,
    );
  }

  /**
   * Reads the path.
   *
   * @param call The call input.
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
  private async readPath<T>(
    call: (target: string) => Promise<T>,
    full: string,
    label?: string,
  ): Promise<T> {
    const shown: string = typeof label === 'undefined' ? full : label;
    return await this.metadataReader.read(
      call,
      full,
      shown,
    );
  }
}
