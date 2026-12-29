
import type { LineWrapper as Base64LineWrapper } from './line-wrapper.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Encodes base64 input data and reports byte metadata. */
export class Encoder {
  private readonly results: BufferResultFactory;

  private readonly wrapper: Base64LineWrapper;

  public constructor(results: BufferResultFactory, wrapper: Base64LineWrapper) {
    this.results = results;
    this.wrapper = wrapper;
  }

  public encode(data: Buf, wrap: number): ToolResult {
    const encoded: string = data.toString('base64');
    const body: string = this.wrapper.wrap(encoded, wrap);
    return this.results.text(body, {
      bytes: data.length,
      encoded: true,
    });
  }
}
