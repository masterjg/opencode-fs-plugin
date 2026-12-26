import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { DefaultBufferGuard } from '@/core/support/readonly/default-buffer-guard.js';

const bufferGuard = new DefaultBufferGuard();

it('detects Buffer values and rejects async iterables', (): void => {
  expect(bufferGuard.isBufferValue(Buffer.from('data'))).toBe(true);
  expect(bufferGuard.isBufferValue(chunkStream([Buffer.from('data')]))).toBe(false);
});
