import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Collector as TextInputCollector } from '@/core/text/input/collector.js';
import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';

/**
 * Collects complete text-tool input buffers after opening its stream.
 */
export class CollectingTextInputReader implements TextInputCollector {
  protected readonly opener: TextInputOpener;

  protected readonly reader: BufferedStreamReader;

  /**
   * Creates the collecting text input reader instance.
   *
   * @param opener The opener argument.
   * @param reader The reader argument.
   */
  public constructor(opener: TextInputOpener, reader: BufferedStreamReader) {
    this.opener = opener;
    this.reader = reader;
  }

  /**
   * Reads the configured value.
   *
   * @param ctx The ctx input. Supplied by the caller.
   * @param paths The paths input. Supplied by the caller.
   * @param stdin The stdin input. Supplied by the caller.
   * @returns The resulting value.
   */
  public readonly read: TextInputCollector['read'] = async (
    ctx,
    paths,
    stdin,
  ): Promise<CollectedTextInput> => {
    const opened: OpenedTextInput = await this.openInput(
      ctx,
      paths,
      stdin,
    );
    return {
      data: await this.reader.collect(opened.stream),
      targets: opened.targets,
    };
  };

  /**
   * Opens the input.
   *
   * @param ctx The ctx argument.
   * @param paths The paths argument.
   * @param stdin The stdin argument.
   * @returns The resulting value.
   */
  protected async openInput(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<OpenedTextInput> {
    return await this.opener.open(
      ctx,
      paths,
      stdin,
    );
  }
}
