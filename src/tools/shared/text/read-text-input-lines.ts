import { CollectingTextInputReader } from './read-text-input.js';
import type { LineTextInput } from './line-text-input.js';
import type { OpenedTextInput } from './opened-text-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextLineInputReader } from './text-line-input-reader.js';

/** Decodes opened text-tool input streams into line chunks. */
export class LineStreamTextInputReader extends CollectingTextInputReader implements TextLineInputReader {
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
