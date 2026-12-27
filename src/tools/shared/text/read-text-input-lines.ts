import type { LineTextInput } from './line-text-input.js';
import type { OpenedTextInput } from './opened-text-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputOpener } from './text-input-opener.js';
import type { TextLineInputReader } from './text-line-input-reader.js';

/** Decodes opened text-tool input streams into line chunks. */
export class LineStreamTextInputReader implements TextLineInputReader {
  private readonly opener: TextInputOpener;

  private readonly reader: StreamReader;

  public constructor(opener: TextInputOpener, reader: StreamReader) {
    this.opener = opener;
    this.reader = reader;
  }

  public async readLines(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<LineTextInput> {
    const opened: OpenedTextInput = await this.opener.open(
      ctx,
      paths,
      stdin,
    );
    return {
      stream: this.reader.lines(opened.stream),
      targets: opened.targets,
    };
  }
}
