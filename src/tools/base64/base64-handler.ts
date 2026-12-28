import { Base64Decoder } from './base64-decoder.js';
import type { Base64Decoding } from './base64-decoding.js';
import { Base64Encoder } from './base64-encoder.js';
import type { Base64Encoding } from './base64-encoding.js';
import type { Base64Input } from './base64-input.js';
import { Base64LineWrapper } from './base64-line-wrapper.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_WRAP = 76;

/** Executes base64 calls by encoding or decoding file and stdin input. */
export class Base64Handler extends TextToolHandler<Base64Input> implements ToolHandler<Base64Input> {
  private readonly decoder: Base64Decoding = new Base64Decoder(new BufferResultFactory());

  private readonly encoder: Base64Encoding = new Base64Encoder(
    new BufferResultFactory(),
    new Base64LineWrapper(),
  );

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
