import type { Buf } from '@/core/readonly/buf.js';
import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/u;

const GARBAGE_PATTERN = /[^A-Za-z0-9+/=]/gu;

const WHITESPACE_PATTERN = /\s+/gu;

const BASE64_BLOCK_CHARS = 4;

const INVALID_SINGLE_TAIL_CHARS = 1;

/**
 * Decodes base64 text while validating length and alphabet.
 */
export class Decoder {
  private readonly results: BufferResultFactory;

  /**
   * Creates the decoder instance.
   *
   * @param results The results input.
   */
  public constructor(results: BufferResultFactory) {
    this.results = results;
  }

  /**
   * Handles the decode operation.
   *
   * @param data The data input.
   * @param ignoreGarbage The ignore garbage input.
   * @returns The resulting value.
   */
  public decode(data: Buf, ignoreGarbage: boolean): ToolResult {
    const cleaned: string = ignoreGarbage
      ? data.toString('latin1').replaceAll(GARBAGE_PATTERN, '')
      : data.toString('latin1').replaceAll(WHITESPACE_PATTERN, '');
    if (cleaned.length % BASE64_BLOCK_CHARS === INVALID_SINGLE_TAIL_CHARS || !BASE64_PATTERN.test(cleaned)) {
      throw new FsError('Invalid base64 input.', 'invalid');
    }
    const decoded: Buffer = Buffer.from(cleaned, 'base64');
    return this.results.binary(decoded, {
      bytes: decoded.length,
      encoded: false,
    });
  }
}
