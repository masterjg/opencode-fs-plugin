import type { Buf } from '../../support/readonly/buf.js';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../runtime.js';
import type { StreamWriter } from './stream-writer.js';

/** Async file writer backed by the injected runtime filesystem. */
export class FileStreamWriter implements StreamWriter {
  private readonly errors: ErrorNormalizer;

  private readonly runtime: Runtime;

  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.errors = errors;
    this.runtime = runtime;
  }

  private static isBufferData(data: Ro<AsyncIterable<Buffer> | Buffer>): data is Buf {
    return Buffer.isBuffer(data);
  }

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
