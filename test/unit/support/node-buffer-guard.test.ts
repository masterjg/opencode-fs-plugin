import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { NodeBufferGuard } from '@/core/support/readonly/node-buffer-guard.js';

const bufferGuard = new NodeBufferGuard();

it('detects Buffer values and rejects async iterables', (): void => {
  expect(bufferGuard.isBufferValue(Buffer.from('data'))).toBe(true);
  expect(bufferGuard.isBufferValue(chunkStream([Buffer.from('data')]))).toBe(false);
});
