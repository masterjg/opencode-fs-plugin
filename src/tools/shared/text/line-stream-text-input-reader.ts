import { CollectingTextInputReader } from './collecting-text-input-reader.js';
import type { LineTextInput } from './line-text-input.js';
import type { OpenedTextInput } from './opened-text-input.js';
import type { TextLineInputReader } from './text-line-input-reader.js';

/** Decodes opened text-tool input streams into line chunks. */
export class LineStreamTextInputReader extends CollectingTextInputReader implements TextLineInputReader {
  public readonly readLines: TextLineInputReader['readLines'] = async (
    ctx,
    paths,
    stdin,
  ): Promise<LineTextInput> => {
    const opened: OpenedTextInput = await this.openInput(
      ctx,
      paths,
      stdin,
    );
    const stream = this.reader.lines(opened.stream);
    return {
      stream,
      targets: opened.targets,
    };
  };
}
