import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { InputDataResolver } from '@/tools/system/command/surface/input-data-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Resolves child stdin from pipeline stdin or the explicit input string.
 */
export class InputData implements InputDataResolver {
  private readonly reader: BufferedStreamReader;

  /**
   * Creates the input data instance.
   *
   * @param reader The reader argument.
   */
  public constructor(reader: BufferedStreamReader) {
    this.reader = reader;
  }

  /**
   * Resolves the configured value.
   *
   * @param input The input argument.
   * @param io The io input. Supplied by the caller.
   * @returns The resulting value.
   */
  public async resolve(input: Ro<CommandInput>, io: Ro<IO>): Promise<Buffer | undefined> {
    if (typeof io.stdin !== 'undefined') {
      return await this.reader.collect(io.stdin);
    }
    if (typeof input.stdin === 'undefined') {
      return NO_VALUE;
    }
    return Buffer.from(input.stdin);
  }
}
