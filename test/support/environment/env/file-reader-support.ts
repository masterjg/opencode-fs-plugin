import type { Buf } from '@/core/readonly/buf.js';
import type { Reader as EnvFileReader } from '@/core/environment/env-file/reader.js';

/**
 * Handles the fake reader operation.
 *
 * @param data The data input.
 * @param chunkSize The chunk size input.
 * @returns The resulting value.
 */
const fakeReader = (data: Buf, chunkSize: number = data.length): EnvFileReader => ({
  /**
   * Reads the configured value.
   *
   * @param buffer The buffer input.
   * @param offset The offset input.
   * @param length The length input.
   * @param position The position input.
   * @returns The resulting value.
   */
  read: async (
    buffer: Buf,
    offset: number,
    length: number,
    position: number,
  ): Promise<{ readonly bytesRead: number }> => {
    await Promise.resolve();
    const span: number = Math.min(length, chunkSize);
    const end: number = Math.min(position + span, data.length);
    const chunk: Buffer = Buffer.from(data.subarray(position, end));
    chunk.copy(buffer, offset);
    return { bytesRead: chunk.length };
  },
});

/**
 * Shared env-file reader test fixtures.
 */
export const fileReaderSupport = { fakeReader };
