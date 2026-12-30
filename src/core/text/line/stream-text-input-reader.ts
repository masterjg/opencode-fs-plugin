import { CollectingTextInputReader } from '@/core/text/collecting-text-input-reader.js';
import type { TextInput as LineTextInput } from '@/core/text/line/text-input.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import type { InputReader as TextLineInputReader } from '@/core/text/line/input-reader.js';

/**
 * Decodes opened text-tool input streams into line chunks.
 */
export class StreamTextInputReader extends CollectingTextInputReader implements TextLineInputReader {
  /**
   * Reads the lines.
   *
   * @param ctx The ctx input. Supplied by the caller.
   * @param paths The paths input. Supplied by the caller.
   * @param stdin The stdin input. Supplied by the caller.
   * @returns The resulting value.
   */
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
