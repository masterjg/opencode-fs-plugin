import { Decoder as Base64Decoder } from '@/tools/text/transform/base64/decoder.js';
import { Encoder as Base64Encoder } from '@/tools/text/transform/base64/encoder.js';
import type { Input as Base64Input } from '@/tools/text/transform/base64/input.js';
import { LineWrapper as Base64LineWrapper } from '@/tools/text/transform/base64/line-wrapper.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_WRAP = 76;

/**
 * Executes base64 calls by encoding or decoding file and stdin input.
 */
export class Handler extends TextToolHandler<Base64Input> implements ToolHandler<Base64Input> {
  private readonly decoder: Base64Decoder = new Base64Decoder(new BufferResultFactory());

  private readonly encoder: Base64Encoder = new Base64Encoder(
    new BufferResultFactory(),
    new Base64LineWrapper(),
  );

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public readonly execute: ToolHandler<Base64Input>['execute'] = async (
    ctx,
    input,
    io,
  ): Promise<ToolResult> => {
    const collected: CollectedTextInput = await this.collect(ctx, { input, io });
    if (input.decode ?? false) {
      return this.decoder.decode(collected.data, input.ignoreGarbage ?? false);
    }
    return this.encoder.encode(collected.data, input.wrap ?? DEFAULT_WRAP);
  };
}
