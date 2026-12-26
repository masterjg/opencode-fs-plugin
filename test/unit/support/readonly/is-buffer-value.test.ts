import { expect, it } from 'vitest';
import { chunkStream } from '../../../support/chunk-stream.js';
import { isBufferValue } from '@/core/support/readonly/is-buffer-value.js';

it('detects Buffer values and rejects async iterables', (): void => {
  expect(isBufferValue(Buffer.from('data'))).toBe(true);
  expect(isBufferValue(chunkStream([Buffer.from('data')]))).toBe(false);
});
