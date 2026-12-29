import type { Buf } from '@/core/support/readonly/buf.js';
import type { Reader as EnvFileReader } from '@/core/environment/env-file/reader.js';

const fakeReader = (data: Buf, chunkSize: number = data.length): EnvFileReader => ({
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

/** Shared env-file reader test fixtures. */
export const envFileReaderSupport = { fakeReader };
