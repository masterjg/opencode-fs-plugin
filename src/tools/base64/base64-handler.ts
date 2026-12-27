import { Base64Decoder } from './decode-base64.js';
import type { Base64Decoding } from './base64-decoding.js';
import { Base64Encoder } from './encode-base64.js';
import type { Base64Encoding } from './base64-encoding.js';
import type { Base64Input } from './base64-input.js';
import { Base64LineWrapper } from './wrap-base64.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputCollector } from '@/tools/shared/text/text-input-collector.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_WRAP = 76;

/** Executes base64 calls by encoding or decoding file and stdin input. */
export class Base64Handler implements ToolHandler<Base64Input> {
  private readonly collector: TextInputCollector;

  private readonly decoder: Base64Decoding;

  private readonly encoder: Base64Encoding;

  public constructor() {
    const results: ResultFactory = new BufferResultFactory();
    this.decoder = new Base64Decoder(results);
    this.encoder = new Base64Encoder(results, new Base64LineWrapper());
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.collector = new CollectingTextInputReader(
      new SandboxTextInputOpener(
        new PermissionCheckingReadTargetResolver(),
        stream,
      ),
      stream,
    );
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<Base64Input>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = input.paths ?? [];
    const collected: CollectedTextInput = await this.collector.read(
      ctx,
      paths,
      io.stdin,
    );
    if (input.decode ?? false) {
      return this.decoder.decode(collected.data, input.ignoreGarbage ?? false);
    }
    return this.encoder.encode(collected.data, input.wrap ?? DEFAULT_WRAP);
  }
}
