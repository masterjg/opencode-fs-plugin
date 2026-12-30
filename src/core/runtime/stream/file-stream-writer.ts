import type { Buf } from '@/core/readonly/buf.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Async file writer backed by the injected runtime filesystem.
 */
export class FileStreamWriter {
  private readonly errors: ErrorNormalizer;

  private readonly runtime: Runtime;

  /**
   * Creates the file stream writer instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.errors = errors;
    this.runtime = runtime;
  }

  /**
   * Checks the buffer data condition.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  private static isBufferData(data: Ro<AsyncIterable<Buffer> | Buffer>): data is Buf {
    return Buffer.isBuffer(data);
  }

  /**
   * Writes the all.
   *
   * @param path The path input.
   * @param data The data input.
   * @param append The append input.
   */
  public async writeAll(
    path: string,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    append: boolean = false,
  ): Promise<void> {
    let handle: FileHandle | undefined;
    try {
      handle = await this.runtime.fs.open(path, append ? 'a' : 'w');
      if (FileStreamWriter.isBufferData(data)) {
        await handle.write(Buffer.from(data));
      } else {
        for await (const chunk of data) {
          await handle.write(chunk);
        }
      }
    } catch (error: unknown) {
      throw this.errors.from(error);
    } finally {
      await handle?.close();
    }
  }
}
