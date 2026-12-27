import type { Base64Encoding } from './base64-encoding.js';
import type { Base64Wrapping } from './base64-wrapping.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Encodes base64 input data and reports byte metadata. */
export class Base64Encoder implements Base64Encoding {
  private readonly results: Ro<ResultFactory>;

  private readonly wrapper: Ro<Base64Wrapping>;

  public constructor(results: Ro<ResultFactory>, wrapper: Ro<Base64Wrapping>) {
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
