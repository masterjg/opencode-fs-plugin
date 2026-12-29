
import type { Buf } from '@/core/support/readonly/buf.js';
import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/u;
const GARBAGE_PATTERN = /[^A-Za-z0-9+/=]/gu;
const WHITESPACE_PATTERN = /\s+/gu;

/** Decodes base64 text while validating length and alphabet. */
export class Decoder {
  private readonly four: number = FOUR;

  private readonly one: number = ONE;

  private readonly results: BufferResultFactory;

  public constructor(results: BufferResultFactory) {
    this.results = results;
  }

  public decode(data: Buf, ignoreGarbage: boolean): ToolResult {
    const cleaned: string = ignoreGarbage
      ? data.toString('latin1').replaceAll(GARBAGE_PATTERN, '')
      : data.toString('latin1').replaceAll(WHITESPACE_PATTERN, '');
    if (cleaned.length % this.four === this.one || !BASE64_PATTERN.test(cleaned)) {
      throw new FsError('Invalid base64 input.', 'invalid');
    }
    const decoded: Buffer = Buffer.from(cleaned, 'base64');
    return this.results.binary(decoded, {
      bytes: decoded.length,
      encoded: false,
    });
  }
}
